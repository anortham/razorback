#!/usr/bin/env bash
#
# bump-version.sh — bump version numbers across all declared files,
# with drift detection and repo-wide audit for missed files.
#
# Usage:
#   bump-version.sh <new-version>       Bump all declared files to new version
#   bump-version.sh --check             Report current versions (detect drift)
#   bump-version.sh --check <version>   Also require the agreed version to equal <version>
#   bump-version.sh --audit             Check + grep repo for old version strings
#   bump-version.sh --release [version] Publish the GitHub release for tag v<version>
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG="$REPO_ROOT/.version-bump.json"

if [[ ! -f "$CONFIG" ]]; then
  echo "error: .version-bump.json not found at $CONFIG" >&2
  exit 1
fi

# --- helpers ---

# jq for Windows ends each output line with CRLF. Without this, a config value
# carries a carriage return into a comparison, a pattern, or a rewritten manifest.
jq() {
  command jq "$@" | tr -d '\r'
}

# Convert a dotted field path to a jq path: "plugins.0.version" -> .plugins[0].version
jq_path_into() {
  local rest="$1" result="" segment
  while [[ -n "$rest" ]]; do
    if [[ "$rest" == *.* ]]; then
      segment="${rest%%.*}"
      rest="${rest#*.}"
    else
      segment="$rest"
      rest=""
    fi
    [[ -z "$segment" ]] && continue
    if [[ "$segment" =~ ^[0-9]+$ ]]; then
      result="${result:-.}[$segment]"
    else
      result+=".$segment"
    fi
  done
  JQ_PATH="${result:-.}"
}

jq_path() {
  jq_path_into "$1"
  printf '%s\n' "$JQ_PATH"
}

# Read a dotted field path from a JSON file.
# Handles both simple ("version") and nested ("plugins.0.version") paths.
read_json_field() {
  local file="$1" field="$2"
  jq_path_into "$field"
  jq -r "$JQ_PATH" "$file"
}

# Write a dotted field path in a JSON file, preserving formatting.
write_json_field() {
  local file="$1" field="$2" value="$3"
  local tmp="${file}.tmp"
  jq_path_into "$field"
  jq --arg v "$value" "${JQ_PATH} = \$v" "$file" > "$tmp" && mv "$tmp" "$file"
}

# Cached declared files from config (parallel arrays of paths and fields).
DECLARED_PATHS=()
DECLARED_FIELDS=()
DECLARED_LOADED=0

load_declared_files() {
  if [[ "$DECLARED_LOADED" -eq 1 ]]; then
    return
  fi
  local path field
  while IFS=$'\t' read -r path field; do
    [[ -z "$path" ]] && continue
    DECLARED_PATHS+=("$path")
    DECLARED_FIELDS+=("$field")
  done < <(jq -r '.files[] | "\(.path)\t\(.field)"' "$CONFIG")
  DECLARED_LOADED=1
}

# Read the list of declared files from config.
# Outputs lines of "path<TAB>field"
declared_files() {
  load_declared_files
  local i
  for ((i = 0; i < ${#DECLARED_PATHS[@]}; i++)); do
    printf '%s\t%s\n' "${DECLARED_PATHS[i]}" "${DECLARED_FIELDS[i]}"
  done
}

# Read the audit exclude patterns from config.
audit_excludes() {
  jq -r '.audit.exclude[]' "$CONFIG" 2>/dev/null
}

# Read the commit-subject patterns that release notes drop (extended regex).
release_excluded_subjects() {
  jq -r '.release.excludeSubjects[]?' "$CONFIG" 2>/dev/null
}

# The agreed version across declared files, or empty when they disagree.
agreed_version() {
  load_declared_files
  local i path field fullpath ver agreed=""
  for ((i = 0; i < ${#DECLARED_PATHS[@]}; i++)); do
    path="${DECLARED_PATHS[i]}"
    field="${DECLARED_FIELDS[i]}"
    fullpath="$REPO_ROOT/$path"
    [[ -f "$fullpath" ]] || continue
    ver=$(read_json_field "$fullpath" "$field")
    if [[ -z "$agreed" ]]; then
      agreed="$ver"
    elif [[ "$ver" != "$agreed" ]]; then
      return 0
    fi
  done
  if [[ -n "$agreed" ]]; then
    printf '%s\n' "$agreed"
  fi
}

# --- commands ---

CHECK_CURRENT_VERSION=""

cmd_check() {
  local expected="${1:-}"
  local has_drift=0
  local -a versions=()
  local i path field fullpath ver
  CHECK_CURRENT_VERSION=""

  load_declared_files

  echo "Version check:"
  echo ""

  for ((i = 0; i < ${#DECLARED_PATHS[@]}; i++)); do
    path="${DECLARED_PATHS[i]}"
    field="${DECLARED_FIELDS[i]}"
    fullpath="$REPO_ROOT/$path"
    if [[ ! -f "$fullpath" ]]; then
      printf "  %-45s  MISSING\n" "$path ($field)"
      has_drift=1
      continue
    fi
    ver=$(read_json_field "$fullpath" "$field")
    printf "  %-45s  %s\n" "$path ($field)" "$ver"
    versions+=("$ver")
  done

  echo ""

  if [[ "${#versions[@]}" -gt 0 ]]; then
    # Check if all versions match
    local first="${versions[0]}" all_same=1
    for ver in "${versions[@]}"; do
      if [[ "$ver" != "$first" ]]; then
        all_same=0
        break
      fi
    done

    if [[ "$all_same" -eq 0 ]]; then
      echo "DRIFT DETECTED — versions are not in sync:"
      local count
      while read -r count ver; do
        if [[ -z "$CHECK_CURRENT_VERSION" ]]; then
          CHECK_CURRENT_VERSION="$ver"
        fi
        echo "  $ver ($count files)"
      done < <(printf '%s\n' "${versions[@]}" | sort | uniq -c | sort -rn)
      has_drift=1
    else
      CHECK_CURRENT_VERSION="$first"
      echo "All declared files are in sync at $first"
    fi
  fi

  # Mutual agreement cannot catch manifests that went stale together. When an
  # expected version is supplied (release tags pass one), the agreed version is
  # compared against that external truth.
  if [[ -n "$expected" && "$has_drift" -eq 0 ]]; then
    if [[ "$CHECK_CURRENT_VERSION" != "$expected" ]]; then
      echo "VERSION MISMATCH — declared files are at $CHECK_CURRENT_VERSION, expected $expected"
      has_drift=1
    else
      echo "Declared version matches expected $expected"
    fi
  fi

  return $has_drift
}

cmd_audit() {
  # First run check. Drift in the declared manifests is a hard failure: remember
  # it and propagate it as the audit's exit status (CI gates on --audit).
  local check_status=0
  cmd_check || check_status=$?
  echo ""

  # Reuse the most common version determined during cmd_check.
  local current_version="$CHECK_CURRENT_VERSION"

  if [[ -z "$current_version" ]]; then
    echo "error: could not determine current version" >&2
    return 1
  fi

  echo "Audit: scanning repo for version string '$current_version'..."
  echo ""

  # Build grep exclude args
  local -a exclude_args=()
  local pattern
  while IFS= read -r pattern; do
    exclude_args+=("--exclude=$pattern" "--exclude-dir=$pattern")
  done < <(audit_excludes)

  # Also always exclude binary files and .git
  exclude_args+=("--exclude-dir=.git" "--exclude-dir=node_modules" "--binary-files=without-match")

  # Grep for the version string
  local found_undeclared=0
  local match
  while IFS= read -r match; do
    local match_file="${match%%:*}"
    # Make path relative to repo root
    local rel_path="${match_file#$REPO_ROOT/}"

    # Check if this file is in the declared list
    local is_declared=0 dp
    for dp in "${DECLARED_PATHS[@]}"; do
      if [[ "$rel_path" == "$dp" ]]; then
        is_declared=1
        break
      fi
    done

    if [[ "$is_declared" -eq 0 ]]; then
      if [[ "$found_undeclared" -eq 0 ]]; then
        echo "UNDECLARED files containing '$current_version':"
        found_undeclared=1
      fi
      echo "  $match"
    fi
  done < <(grep -rn "${exclude_args[@]}" -F "$current_version" "$REPO_ROOT" 2>/dev/null || true)

  if [[ "$found_undeclared" -eq 0 ]]; then
    echo "No undeclared files contain the version string. All clear."
  else
    echo ""
    echo "Review the above files — if they should be bumped, add them to .version-bump.json"
    echo "If they should be skipped, add them to the audit.exclude list."
  fi

  # Undeclared references are advisory (prose may legitimately mention the
  # version); only declared-manifest drift fails the audit.
  return $check_status
}

cmd_bump() {
  local new_version="$1"

  # Validate semver-ish format
  if [[ ! "$new_version" =~ ^[0-9]+\.[0-9]+\.[0-9]+ ]]; then
    echo "error: '$new_version' doesn't look like a version (expected X.Y.Z)" >&2
    exit 1
  fi

  load_declared_files

  echo "Bumping all declared files to $new_version..."
  echo ""

  local i path field fullpath old_ver
  for ((i = 0; i < ${#DECLARED_PATHS[@]}; i++)); do
    path="${DECLARED_PATHS[i]}"
    field="${DECLARED_FIELDS[i]}"
    fullpath="$REPO_ROOT/$path"
    if [[ ! -f "$fullpath" ]]; then
      echo "  SKIP (missing): $path"
      continue
    fi
    old_ver=$(read_json_field "$fullpath" "$field")
    write_json_field "$fullpath" "$field" "$new_version"
    printf "  %-45s  %s -> %s\n" "$path ($field)" "$old_ver" "$new_version"
  done

  local npm_lock="$REPO_ROOT/package-lock.json"
  if [[ -f "$npm_lock" ]]; then
    local lock_tmp="${npm_lock}.tmp"
    jq --arg v "$new_version" '.version = $v | if .packages[""] then .packages[""].version = $v else . end' "$npm_lock" > "$lock_tmp" && mv "$lock_tmp" "$npm_lock"
  fi

  echo ""
  echo "Done. Running audit to check for missed files..."
  echo ""
  cmd_audit
}

# --- release ---

git_in_repo() {
  git -C "$REPO_ROOT" rev-parse --git-dir >/dev/null 2>&1
}

# Prove the tagged commit itself declares the version being released. Checking
# the working tree instead would pass for whatever is checked out right now,
# which says nothing about an older tag being back-filled.
verify_tag_manifests() {
  local tag="$1" version="$2" mismatch=0
  local i path field blob ver

  load_declared_files

  echo "Manifest check at $tag:"
  echo ""
  for ((i = 0; i < ${#DECLARED_PATHS[@]}; i++)); do
    path="${DECLARED_PATHS[i]}"
    field="${DECLARED_FIELDS[i]}"
    if ! blob=$(git -C "$REPO_ROOT" show "$tag:$path" 2>/dev/null); then
      printf "  %-45s  MISSING\n" "$path ($field)"
      mismatch=1
      continue
    fi
    jq_path_into "$field"
    ver=$(printf '%s' "$blob" | jq -r "$JQ_PATH")
    printf "  %-45s  %s\n" "$path ($field)" "$ver"
    if [[ "$ver" != "$version" ]]; then
      mismatch=1
    fi
  done

  echo ""
  return $mismatch
}

# Commit trailers carry session and authorship metadata that release notes drop.
strip_trailers() {
  grep -vE '^(Claude-Session|Co-Authored-By|Co-authored-by|Signed-off-by|Change-Id): ' || true
}

# Drop leading and trailing blank lines, keep interior ones.
trim_blank_lines() {
  awk '
    /^[[:space:]]*$/ { pending++; next }
    { while (started && pending-- > 0) print ""; pending = 0; started = 1; print }
  '
}

release_title() {
  local version="$1" subject="$2" prefix="release: $version "
  if [[ "$subject" == "$prefix"* ]]; then
    echo "v$version — ${subject#"$prefix"}"
  else
    echo "v$version"
  fi
}

# Body of the tagged commit, minus its subject line and trailers.
release_prose() {
  local tag="$1"
  git -C "$REPO_ROOT" log -1 --pretty=format:'%b' "$tag^{commit}" | strip_trailers | trim_blank_lines
}

# One bullet per non-merge commit since the previous tag, oldest first, skipping
# the release commit itself and any subject the config excludes.
release_bullets() {
  local tag="$1" version="$2"
  local previous range
  previous=$(git -C "$REPO_ROOT" describe --tags --abbrev=0 "$tag^" 2>/dev/null || true)
  if [[ -n "$previous" ]]; then
    range="$previous..$tag"
  else
    range="$tag"
  fi

  local filter_re="" pattern
  while IFS= read -r pattern; do
    [[ -z "$pattern" ]] && continue
    if [[ -n "$filter_re" ]]; then
      filter_re+="|$pattern"
    else
      filter_re="$pattern"
    fi
  done < <(release_excluded_subjects)

  local subject
  while IFS= read -r subject || [[ -n "$subject" ]]; do
    [[ -z "$subject" ]] && continue
    if [[ "$subject" == "release: $version"* ]]; then
      continue
    fi
    if [[ -n "$filter_re" && "$subject" =~ $filter_re ]]; then
      continue
    fi
    echo "- $subject"
  done < <(git -C "$REPO_ROOT" log --no-merges --reverse --pretty=format:'%s' "$range")
}

release_notes() {
  local tag="$1" version="$2" subject="${3:-}"
  local prose bullets
  prose=$(release_prose "$tag")
  bullets=$(release_bullets "$tag" "$version")

  if [[ -n "$prose" && -n "$bullets" ]]; then
    printf '%s\n\n## Changes\n\n%s\n' "$prose" "$bullets"
  elif [[ -n "$prose" ]]; then
    printf '%s\n' "$prose"
  elif [[ -n "$bullets" ]]; then
    printf '%s\n' "$bullets"
  else
    if [[ -z "$subject" ]]; then
      subject=$(git -C "$REPO_ROOT" log -1 --pretty=format:'%s' "$tag^{commit}")
    fi
    printf '%s\n' "- $subject"
  fi
}

TEMP_NOTES_FILE=""
cleanup_temp_notes() {
  if [[ -n "$TEMP_NOTES_FILE" ]]; then
    rm -f "$TEMP_NOTES_FILE"
  fi
}
trap cleanup_temp_notes EXIT

cmd_release() {
  local version="" notes_override="" dry_run=0

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --dry-run) dry_run=1 ;;
      --notes-file)
        shift
        notes_override="${1:-}"
        if [[ -z "$notes_override" ]]; then
          echo "error: --notes-file needs a path" >&2
          exit 1
        fi
        ;;
      --*)
        echo "error: unknown --release flag '$1'" >&2
        exit 1
        ;;
      *)
        version="$1"
        ;;
    esac
    shift
  done

  if ! git_in_repo; then
    echo "error: --release needs a git repository at $REPO_ROOT" >&2
    exit 1
  fi

  if [[ -z "$version" ]]; then
    version=$(agreed_version)
    if [[ -z "$version" ]]; then
      echo "error: declared manifests disagree — run --check and fix the drift first" >&2
      exit 1
    fi
  fi

  local tag="v$version"

  if ! git -C "$REPO_ROOT" rev-parse -q --verify "refs/tags/$tag" >/dev/null; then
    echo "error: tag $tag does not exist locally" >&2
    echo "  create it with: git tag -a $tag -m 'release: $version'" >&2
    exit 1
  fi

  if ! verify_tag_manifests "$tag" "$version"; then
    echo "error: $tag does not declare version $version — release aborted" >&2
    exit 1
  fi

  local subject title notes_file
  subject=$(git -C "$REPO_ROOT" log -1 --pretty=format:'%s' "$tag^{commit}")
  title=$(release_title "$version" "$subject")

  if [[ -n "$notes_override" ]]; then
    if [[ ! -f "$notes_override" ]]; then
      echo "error: notes file not found: $notes_override" >&2
      exit 1
    fi
    notes_file="$notes_override"
  else
    TEMP_NOTES_FILE=$(mktemp "${TMPDIR:-/tmp}/razorback-release-XXXXXX.md")
    notes_file="$TEMP_NOTES_FILE"
    release_notes "$tag" "$version" "$subject" > "$notes_file"
  fi

  if [[ "$dry_run" -eq 1 ]]; then
    echo "DRY RUN — nothing published."
    echo ""
    echo "  tag:    $tag"
    echo "  title:  $title"
    echo ""
    echo "--- notes ---"
    cat "$notes_file"
    echo "--- end notes ---"
    echo ""
    echo "Publish-only checks skipped: clean tree, gh auth, pushed tag, existing release."
    return 0
  fi

  if [[ -n "$(git -C "$REPO_ROOT" status --porcelain)" ]]; then
    echo "error: working tree is dirty — commit or stash before releasing" >&2
    exit 1
  fi

  if ! command -v gh >/dev/null 2>&1; then
    echo "error: gh CLI not found — install it or create the release by hand" >&2
    exit 1
  fi

  if ! gh auth status >/dev/null 2>&1; then
    echo "error: gh is not authenticated — run 'gh auth login'" >&2
    exit 1
  fi

  if [[ -z "$(git -C "$REPO_ROOT" ls-remote --tags origin "refs/tags/$tag" 2>/dev/null)" ]]; then
    echo "error: tag $tag is not on origin" >&2
    echo "  push it with: git push origin $tag" >&2
    exit 1
  fi

  if (cd "$REPO_ROOT" && gh release view "$tag" >/dev/null 2>&1); then
    echo "error: release $tag already exists — edit it with 'gh release edit $tag'" >&2
    exit 1
  fi

  # Back-filled releases must not steal the Latest badge from a newer tag.
  local newest latest_flag
  newest=$(git -C "$REPO_ROOT" tag --sort=-v:refname | head -1)
  if [[ "$newest" == "$tag" ]]; then
    latest_flag="--latest"
  else
    latest_flag="--latest=false"
  fi

  echo "Publishing $tag as \"$title\"..."
  (cd "$REPO_ROOT" && gh release create "$tag" --verify-tag --title "$title" \
    --notes-file "$notes_file" "$latest_flag")
}

# --- main ---

case "${1:-}" in
  --check)
    cmd_check "${2:-}"
    ;;
  --audit)
    cmd_audit
    ;;
  --release)
    shift
    cmd_release "$@"
    ;;
  --help|-h|"")
    echo "Usage: bump-version.sh <new-version> | --check [expected-version] | --audit"
    echo "       bump-version.sh --release [version] [--dry-run] [--notes-file PATH]"
    echo ""
    echo "  <new-version>       Bump all declared files to the given version"
    echo "  --check             Show current versions, detect drift"
    echo "  --check <version>   Also require the agreed version to equal <version>"
    echo "  --audit             Check + scan repo for undeclared version references"
    echo "  --release           Publish the GitHub release for tag v<version>"
    echo "                      (defaults to the agreed manifest version)"
    echo "    --dry-run         Print the title and notes, publish nothing"
    echo "    --notes-file PATH Publish hand-written notes instead of generated ones"
    echo ""
    echo "Release order: bump -> commit -> git tag -a vX.Y.Z -> git push --follow-tags"
    echo "               -> bump-version.sh --release"
    exit 0
    ;;
  --*)
    echo "error: unknown flag '$1'" >&2
    exit 1
    ;;
  *)
    cmd_bump "$1"
    ;;
esac
