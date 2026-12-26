---
name: codex-cli
description: Runs Codex (OpenAI) headless for reviews, second opinions, and delegated tasks with redaction. Use when asked to "ask codex", "codex review", "delegate to codex", for Codex/OpenAI, or for an unnamed second-model opinion. Not for convergence loops (razorback:cross-model-convergence).
---

# Codex CLI

Second opinions, code review, adversarial review, and delegation through
`codex exec`. Read [`references/shared-cli-review.md`](references/shared-cli-review.md) before
the first call: policy gate, redaction, payload transport, uncapped/failsafe
rules, completion contract, and evaluation rules live there. Provider for this
skill: `openai` (policy check in razorback:security-review). Other models:
razorback:claude-cli, razorback:grok-cli, razorback:agy-cli.

**Requires:** `codex`, `git`, and Node.js on `PATH`; the bundled redaction and validation helpers run on Node.js. Check with `command -v git node`.

## Running These Recipes

Run every recipe in ONE shell invocation starting with `SKILL_DIR=<this skill's directory>` and `set -u` (shell variables do not survive between harness tool calls; full rules in [`references/shared-cli-review.md`](references/shared-cli-review.md)).

## Defaults

- **Model / reasoning**: inherit Codex defaults; add `-m` only when the user or
  environment names a model. `-p <profile>` selects a `~/.codex/config.toml`
  profile.
- **Wrapper**: every call goes through `"$SKILL_DIR/scripts/codex-exec"`, which
  forwards its arguments to `codex exec`. On Windows it first replaces the
  Microsoft Store `pwsh` (under `WindowsApps`, whose ACL rejects codex's
  restricted sandbox token: `CreateProcessAsUserW failed: 5`) with the MSI
  build (`C:/Program Files/PowerShell/7`, override `RAZORBACK_PWSH_DIR`) and
  probes `codex sandbox`. A failed preflight exits 2, consumes no invocation,
  and prints the fix. Off Windows it is a pass-through.
- **Sandbox**: `-s read-only` for review and second opinion;
  `--sandbox workspace-write` for delegation (`--full-auto` is deprecated).
  Never pass `-a`/`--ask-for-approval` to `exec`: codex 0.143 removed it
  (`unexpected argument '-a'`). `--dangerously-bypass-approvals-and-sandbox`
  only on explicit user request inside an external sandbox.
- **Always**: `--ephemeral --color never`, `2>"$ERR_FILE"`, and `< /dev/null`
  (`< NUL` on Windows cmd/PowerShell) on every call that does not pipe a
  prompt. `codex exec` reads stdin to EOF; an open stdin on Windows hangs it
  forever.
- **Stderr**: set `ERR_FILE=$(mktemp)`. Codex writes progress and errors there.
  Never discard it: a rejected argument or a failed preflight shows up only
  in that file. Delete it after you read it.
- **Working directory**: `-C <dir>`. **Clean capture**: `-o <file>` writes the
  final message to a file.
- **Caps & timeout**: uncapped (no turn/spend caps) with a 30-min harness
  failsafe and campaign accounting per `references/shared-cli-review.md`.
- **Auth**: ChatGPT OAuth. If `codex login status` fails, the user runs
  `codex login`.

## Second Opinion (read-only)

```bash
PROMPT="Your prompt here"
# Redact per shared-cli-review.md (sets REDACTED_PROMPT), then:
ERR_FILE=$(mktemp)
OUT=$("$SKILL_DIR/scripts/codex-exec" --ephemeral --color never -s read-only -C /path/to/project \
  "$REDACTED_PROMPT" < /dev/null 2>"$ERR_FILE"); RC=$?
printf '%s\n' "$OUT"
[ "$RC" -eq 0 ] && [ -n "$OUT" ] || { echo "codex failed (exit $RC)" >&2; tail -n 20 "$ERR_FILE" >&2; }
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE" "$ERR_FILE"
```

Codex reads files itself; name paths in the prompt (no `@file` syntax).

## Code Review

Do not use `codex exec review`: its scope flags (`--uncommitted`, `--base`,
`--commit`) reject a prompt, and it sends the diff without redaction.

**Step 1**: set the review directory, scope and base per
[`review-targeting.md`](../using-razorback/references/review-targeting.md).

**Step 2: Export tree, redact, and package bundle** (128 KiB artifact rule in `references/shared-cli-review.md`):

```bash
BUNDLE=$("$SKILL_DIR/../security-review/scripts/prepare-review-bundle" \
  --project-dir "$DIR" --scope "$SCOPE" --base "$USER_BASE" ${FOCUS:+--focus "$FOCUS"}) || exit 1
eval "$BUNDLE"
```

**Step 3: Send**

```bash
ERR_FILE=$(mktemp)
OUT=$(cat "$REVIEW_PROMPT_FILE" | "$SKILL_DIR/scripts/codex-exec" --ephemeral --color never \
  -s read-only --skip-git-repo-check -C "$REVIEW_ROOT" - 2>"$ERR_FILE"); RC=$?
printf '%s\n' "$OUT"
[ "$RC" -eq 0 ] && [ -n "$OUT" ] || { echo "codex failed (exit $RC)" >&2; tail -n 20 "$ERR_FILE" >&2; }
rm -f -- "$REVIEW_PROMPT_FILE" "$ERR_FILE"; rm -rf -- "$REVIEW_ROOT"
```

## Adversarial Review

**Step 2**: render `$ADVERSARIAL_INSTRUCTION` from the shared template, then
run `prepare-review-bundle` with `--instruction "$ADVERSARIAL_INSTRUCTION"`
(omit `--focus`; focus is already in the template):

```bash
TEMPLATE=$(cat "$SKILL_DIR/adversarial-prompt.txt")
HEAD=${TEMPLATE%%'{{TARGET_LABEL}}'*};  REST=${TEMPLATE#*'{{TARGET_LABEL}}'}
MID=${REST%%'{{USER_FOCUS}}'*};         REST=${REST#*'{{USER_FOCUS}}'}
TAIL=${REST%%'{{REVIEW_INPUT}}'*}
ADVERSARIAL_INSTRUCTION="${HEAD}${TARGET}${MID}${FOCUS:-none specified}${TAIL}"
BUNDLE=$("$SKILL_DIR/../security-review/scripts/prepare-review-bundle" \
  --instruction "$ADVERSARIAL_INSTRUCTION" --project-dir "$DIR" --scope "$SCOPE" --base "$USER_BASE") || exit 1
eval "$BUNDLE"
```

**Step 3**: OpenAI structured outputs reject `uniqueItems`, `minItems`,
`minLength`, and `minimum` (HTTP 400 `invalid_json_schema`), so sanitize the
canonical schema with `scripts/openai-schema`; `validate-review-output`
enforces the stripped constraints afterwards.

```bash
SCHEMA_FILE=$(mktemp); RESULT_FILE=$(mktemp); NORMALIZED_RESULT_FILE=$(mktemp); ERR_FILE=$(mktemp)
"$SKILL_DIR/scripts/openai-schema" > "$SCHEMA_FILE" || { echo "schema preparation failed" >&2; exit 1; }
trap 'rm -f "$REVIEW_PROMPT_FILE" "$RESULT_FILE" "$SCHEMA_FILE" "$ERR_FILE" "$NORMALIZED_RESULT_FILE"; rm -rf "$REVIEW_ROOT"' EXIT
cat "$REVIEW_PROMPT_FILE" | "$SKILL_DIR/scripts/codex-exec" --ephemeral --color never \
  -s read-only --skip-git-repo-check -C "$REVIEW_ROOT" --output-schema "$SCHEMA_FILE" -o "$RESULT_FILE" - 2>"$ERR_FILE"
"$SKILL_DIR/scripts/validate-review-output" "$RESULT_FILE" > "$NORMALIZED_RESULT_FILE" \
  || { echo "Codex did not return a completed review" >&2; tail -n 20 "$ERR_FILE" >&2; exit 1; }
cat "$NORMALIZED_RESULT_FILE"
```

Accept only the normalized output.

## Delegate a Task

```bash
PROMPT="Task instructions. Apply changes directly."
# Redact per shared-cli-review.md, then:
ERR_FILE=$(mktemp)
OUT=$("$SKILL_DIR/scripts/codex-exec" --ephemeral --color never --sandbox workspace-write -C /path/to/project \
  "$REDACTED_PROMPT" < /dev/null 2>"$ERR_FILE"); RC=$?
printf '%s\n' "$OUT"
[ "$RC" -eq 0 ] && [ -n "$OUT" ] || { echo "codex failed (exit $RC)" >&2; tail -n 20 "$ERR_FILE" >&2; }
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE" "$ERR_FILE"
```

`--add-dir <DIR>` per extra writable directory; `--skip-git-repo-check`
outside a git repo. The exported `$REVIEW_ROOT` has no `.git`, so every
review dispatch against it carries `--skip-git-repo-check`; without it codex
rejects the arguments before any model turn.

## Sessions and Other Projects

- Persistent session: drop `--ephemeral`; follow up with
  `"$SKILL_DIR/scripts/codex-exec" resume --last "$REDACTED_PROMPT" < /dev/null 2>"$ERR_FILE"`.
- Other project: `-C ~/source/other-project`. Codex follows that project's
  `AGENTS.md` (32KB max).
- Truly fresh reviewer: add `--ignore-user-config --ignore-rules` (auth still
  reads `CODEX_HOME`).
- `/goal` works only in interactive Codex sessions; `codex exec` has no equivalent. `codex features list | grep goals` shows whether it is enabled.

## Error Handling

- **Not installed**: `codex --version`; install with `npm install -g @openai/codex`.
- **Windows hang, no output**: stdin stayed open. Kill the process; re-run with
  `< /dev/null` / `< NUL`.
- **Windows `CreateProcessAsUserW failed: 5` / `windows sandbox failed: spawn setup`**:
  the wrapper preflight failed (exit 2, nothing consumed). Install MSI
  PowerShell 7 or set `RAZORBACK_PWSH_DIR`, then dispatch again. Not a finding
  about the code. Do not inline file contents and do not drop to
  `-s danger-full-access` without explicit approval.
- **`--full-auto is deprecated`**: use `--sandbox workspace-write`.
- **`unexpected argument '-a'`**: drop `-a never`; `exec` never prompts.
- **Rate limit** (5-hour rolling window), **timeout tripped**, **empty output**:
  see `references/shared-cli-review.md`. Do not re-run a burned attempt.
  One exception: `razorback:pre-merge-review` Step 3 allows one retry per campaign.
