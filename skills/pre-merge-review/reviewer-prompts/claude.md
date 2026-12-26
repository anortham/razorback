# Reviewer Prompt: claude

Invocation for `claude -p` as the pre-merge adversarial reviewer. Background: `razorback:claude-cli`. `$SKILL_DIR` is the pre-merge-review skill's own base directory, announced when the skill loads. Payload transport, 30-min failsafe timeout, and generic error/cleanup rules live in `SKILL.md` and [`shared-cli-review.md`](../../codex-cli/references/shared-cli-review.md).

## Preconditions

- `claude --version` succeeds; `claude auth status` exits 0 (else blocker taxonomy #1, [`blocker-taxonomy.md`](../../using-razorback/references/blocker-taxonomy.md)).
- Do not add `--bare`: bare mode skips OAuth and keychain auth reads.
- `$REVIEW_ROOT` (exported tree from Step 1, outside `$PROJECT_DIR`, shared by both passes) and `$DIFF`, `$FILE_STAT`, `$COMMIT_LOG`, `$SOURCE_EVIDENCE`, optional `$USER_FOCUS` exist. Never run Claude from the live worktree.
- This reviewer has no MCP tools (`--strict-mcp-config` removes them). It works from the lead's source-backed bundle and the exported tree, and reports missing evidence when they cannot support a conclusion.

## Build the user prompt

The system prompt (`--system-prompt-file`) carries the adversarial stance; the user prompt carries only target context:

```bash
DIFF_AND_CONTEXT="Review the complete code-change bundle for bugs, security issues, correctness problems, and material improvements. Return only the required completion schema with review_completed=true, files_inspected, commands_run, and concrete file/line evidence.

Target: branch <name>: base..HEAD

File stat:
$FILE_STAT

User focus: ${USER_FOCUS:-none specified}

Commit log:
$COMMIT_LOG

Lead source evidence:
$SOURCE_EVIDENCE

Diff:
$DIFF"
```

Append a short plan path if useful; never paste the plan. Pass `RENDERED_PROMPT="$DIFF_AND_CONTEXT"` to `prepare-review-bundle` per `SKILL.md` to produce `$REVIEW_PROMPT_FILE` and `$REVIEW_ARTIFACT`.

## Invocation

`--json-schema` takes a string; strip `$schema` at read time (the validator rejects it). Render the shared adversarial prompt into `$SYSTEM_PROMPT_FILE` via `render-system-prompt` (never pass the raw template with unfilled placeholders).

```bash
PASS=general
SCHEMA_JSON=$(jq -c 'del(."$schema")' < "$SKILL_DIR/../codex-cli/schemas/review-output.schema.json")
PROMPT_TEMPLATE="$SKILL_DIR/../codex-cli/adversarial-prompt.txt"
SYSTEM_PROMPT_FILE="$OUT_DIR/system-prompt-$PASS.txt"
"$SKILL_DIR/../claude-cli/scripts/render-system-prompt" "$PROMPT_TEMPLATE" > "$SYSTEM_PROMPT_FILE" \
  || { echo "system prompt render failed" >&2; exit 1; }

CLAUDE_MODEL="${RAZORBACK_CLAUDE_REVIEW_MODEL:-}"

[ "$(git -C "$PROJECT_DIR" rev-parse HEAD)" = "$REVIEW_REF" ] || exit 1
node "$SKILL_DIR/scripts/reserve-pass.mjs" "$OUT_DIR" "$PASS" "$REVIEW_REF" ${RETRY:-} || exit 1
(cd "$REVIEW_ROOT" && claude -p \
  --no-session-persistence \
  --dangerously-skip-permissions \
  --safe-mode \
  --output-format json \
  --json-schema "$SCHEMA_JSON" \
  --tools "Read,Grep,Glob" \
  --strict-mcp-config \
  ${CLAUDE_MODEL:+--model "$CLAUDE_MODEL"} \
  --system-prompt-file "$SYSTEM_PROMPT_FILE" \
  < "$REVIEW_PROMPT_FILE" > "$OUT_DIR/reviewer-output-$PASS.json" 2> "$OUT_DIR/reviewer-stderr-$PASS.log")
"$SKILL_DIR/../codex-cli/scripts/validate-review-output" "$OUT_DIR/reviewer-output-$PASS.json" > "$OUT_DIR/reviewer-normalized-$PASS.json"
```

`$OUT_DIR` comes from Step 1 (outside `$PROJECT_DIR` and `$REVIEW_ROOT`); set no `trap` on it — `SKILL.md` removes `$OUT_DIR` and `$REVIEW_ROOT` after both passes.

- `--safe-mode` — disables branch-controlled startup hooks and settings while keeping the explicit allowlist.
- `--tools "Read,Grep,Glob"` — CLI-layer read-only enforcement. Do NOT add `Bash`.
- `--strict-mcp-config` — drops inherited MCP servers.
- **No `--max-turns`, no `--max-budget-usd`** — uncapped with the 30-min failsafe per `SKILL.md`.
- **Envelope & cost:** stdout is a JSON envelope with `.structured_output`, `.usage`, and `.total_cost_usd`; render the morning-report cost line from `.total_cost_usd`, `.usage.input_tokens`, `.usage.output_tokens` ("claude used N in / M out tokens, $X.XX").

## Error handling

Generic unavailability, timeout, and schema/completion failures follow `SKILL.md` Step 3 (consumed; one retry per campaign with `RETRY=--retry`, then blocker #1, never #5). Claude-specific cases:

| Trigger | Blocker | Note |
|---|---|---|
| `claude auth status` exits 1 | #1 | Tell the user to run `claude auth login`. |
| Old `--bare` snippet in the command | — | Do not dispatch. If dispatched and failed, the invocation is consumed: fix the command and use the one retry. |

## Security pass

Re-run the same Invocation from the same `$REVIEW_ROOT` after building a fresh `$REVIEW_PROMPT_FILE`, changing only:

```bash
PASS=security
PROMPT_TEMPLATE="$SKILL_DIR/../security-review/security-adversarial-prompt.txt"
```
