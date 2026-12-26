# Reviewer Prompt: codex

Invocation for `codex` as the pre-merge adversarial reviewer. Background: `razorback:codex-cli`. `$SKILL_DIR` is the pre-merge-review skill's own base directory, announced when the skill loads. Payload transport, 30-min failsafe timeout, and generic error/cleanup rules live in `SKILL.md` and [`shared-cli-review.md`](../../codex-cli/references/shared-cli-review.md).

## Preconditions

- `codex --version` succeeds; `codex login status` exits 0 (else blocker taxonomy #1, `razorback:using-razorback` `references/blocker-taxonomy.md`).
- `$REVIEW_ROOT` (exported tree from Step 1, outside `$PROJECT_DIR`, shared by both passes) and `$DIFF`, `$FILE_STAT`, `$COMMIT_LOG`, `$SOURCE_EVIDENCE`, optional `$USER_FOCUS` exist. Never run Codex from the live worktree.
- This reviewer works from the lead's source-backed bundle and the exported tree, and reports missing evidence when they cannot support a conclusion.

## Build the adversarial prompt

Read `$SKILL_DIR/../codex-cli/adversarial-prompt.txt` and substitute:

- `{{TARGET_LABEL}}` ← `"branch <name>: N files changed, base..HEAD"`.
- `{{USER_FOCUS}}` ← `$USER_FOCUS` or `"none specified"`.
- `{{REVIEW_INPUT}}` ← `$FILE_STAT`, `$COMMIT_LOG`, `$SOURCE_EVIDENCE`, `$DIFF` under the labelled `Target:`, `File stat:`, `Commit log:`, `Lead source evidence:`, `Diff:` headings.

Pass the filled prompt as `$RENDERED_PROMPT` to `prepare-review-bundle` per `SKILL.md` to produce `$REVIEW_PROMPT_FILE` and `$REVIEW_ARTIFACT`.

## Invocation

OpenAI structured outputs reject `uniqueItems`, `minItems`, `minLength`, and `minimum` (HTTP 400 `invalid_json_schema`), so sanitize with `openai-schema`; `validate-review-output` enforces every constraint afterwards.

```bash
PASS=general
SCHEMA_FILE="$OUT_DIR/openai-schema.json"
if ! "$SKILL_DIR/../codex-cli/scripts/openai-schema" > "$SCHEMA_FILE"; then
  echo "schema preparation failed" >&2
  exit 1
fi

CODEX_MODEL="${RAZORBACK_CODEX_REVIEW_MODEL:-}"

[ "$(git -C "$PROJECT_DIR" rev-parse HEAD)" = "$REVIEW_REF" ] || exit 1
node "$SKILL_DIR/scripts/reserve-pass.mjs" "$OUT_DIR" "$PASS" "$REVIEW_REF" ${RETRY:-} || exit 1
(cd "$REVIEW_ROOT" && cat "$REVIEW_PROMPT_FILE" | "$SKILL_DIR/../codex-cli/scripts/codex-exec" \
  --ephemeral --color never \
  -s read-only \
  --skip-git-repo-check \
  --ignore-user-config \
  --ignore-rules \
  ${CODEX_MODEL:+-m "$CODEX_MODEL"} \
  --output-schema "$SCHEMA_FILE" \
  - \
  > "$OUT_DIR/reviewer-output-$PASS.json" 2> "$OUT_DIR/reviewer-stderr-$PASS.log")
"$SKILL_DIR/../codex-cli/scripts/validate-review-output" "$OUT_DIR/reviewer-output-$PASS.json" > "$OUT_DIR/reviewer-normalized-$PASS.json"
```

`$OUT_DIR` comes from Step 1 (outside `$PROJECT_DIR` and `$REVIEW_ROOT`); set no `trap` on it — `SKILL.md` removes `$OUT_DIR` and `$REVIEW_ROOT` after both passes.

- `codex-exec` — forwards to `codex exec`. On Windows it runs a sandbox preflight first (preferring MSI `pwsh` over Store `WindowsApps` and proving `codex sandbox` before any model turn).
- `-s read-only` — CLI-layer write block; `--skip-git-repo-check` — exported tree has no `.git`.
- `--ignore-user-config --ignore-rules` — user/project config and branch-controlled rules are not reviewer input.
- `--output-schema` — sanitized shared schema; `-` — prompt from stdin (`$REVIEW_PROMPT_FILE`).
- **Output & cost:** no envelope; codex reports no per-request token counts, so render the morning-report cost line as "not reported by codex-cli".

## Error handling

Generic unavailability, timeout, and schema/completion failures follow `SKILL.md` Step 3 (consumed; one retry per campaign with `RETRY=--retry`, then blocker #1, never #5). Codex-specific cases:

| Trigger | Blocker | Note |
|---|---|---|
| `codex login status` non-zero | #1 | Tell the user to run `codex login`. |
| `codex-exec` preflight exits 2 before any model turn (stderr names the `pwsh` it could not spawn) | none | Not a consumed invocation. Fix the host (MSI PowerShell 7 or `RAZORBACK_PWSH_DIR`) and remove only that reservation (`<pass>.reserved` for a first call; `retry.reserved` for a retry, and keep `RETRY=--retry`) after confirming the wrapper preflight diagnostic. Then dispatch again. |

## Security pass

Re-run the same Invocation from the same `$REVIEW_ROOT` after rendering `$SKILL_DIR/../security-review/security-adversarial-prompt.txt` (with the same `$SOURCE_EVIDENCE`) through `prepare-review-bundle` into a fresh `$REVIEW_PROMPT_FILE`, changing only:

```bash
PASS=security
```
