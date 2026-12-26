---
name: claude-cli
description: Runs a fresh headless Claude (Anthropic, claude -p) for reviews, second opinions, and delegated tasks with redaction. Use when asked to "ask claude", "fresh claude review", "delegate to claude", or for a Claude/Anthropic perspective. Not for convergence loops (razorback:cross-model-convergence).
---

# Claude CLI

Second opinions, code review, and adversarial review from a fresh Claude
session through `claude -p`. The independence is the new session and prompt,
not a different model; the reviewer may be the same build as the author and
shares its blind spots. Read [`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md)
before the first call: policy gate, redaction, payload transport, uncapped/failsafe
rules, completion contract, and evaluation rules live there. Provider for this
skill: `anthropic` (policy check in razorback:security-review). Other models:
razorback:codex-cli (default when none is named), razorback:grok-cli,
razorback:agy-cli.

## Running These Recipes

Run every recipe in ONE shell invocation starting with `SKILL_DIR=<this skill's directory>` and `set -u` (shell variables do not survive between harness tool calls; full rules in [`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md)).

## Pre-flight

**Requires:** `claude`, `git`, `jq`, and Node.js on `PATH`; the bundled redaction and validation helpers run on Node.js. Check with `command -v git jq node`.

```bash
which claude && claude --version
claude auth status | jq '{loggedIn, authMethod, apiProvider, subscriptionType, email, orgName}'
```

Exit 1 or no JSON means not logged in: the user runs `claude auth login`.
`subscriptionType` (`pro|max|team|enterprise`, absent under API key) sets rate
limit expectations. Do not run `claude usage` (hangs 10s+ with no output);
usage lives at `claude.ai/settings` or the interactive `/usage`. Billing split
for `claude -p`: `references/programmatic-billing.md`.

## Defaults

- **Model / effort**: inherit. Optional overrides
  `CLAUDE_MODEL="${RAZORBACK_CLAUDE_REVIEW_MODEL:-}"`,
  `CLAUDE_EFFORT="${RAZORBACK_CLAUDE_REVIEW_EFFORT:-}"` (`low|medium|high|xhigh|max`);
  the `${VAR:+--flag "$VAR"}` guards add the flag only when set.
- **Fallback**: set `CLAUDE_FALLBACK_MODEL=<model[,model]>` only when the user
  configured an explicit fallback; the Step 3 guard then passes
  `--fallback-model` (print mode only).
- **Ephemeral**: `--no-session-persistence` (parity with codex `--ephemeral`).
- **Do not use `--bare`**: bare mode reads auth only from `ANTHROPIC_API_KEY`
  or `apiKeyHelper`, never OAuth or the keychain, so normal logins fail. Fine
  only in CI with a guaranteed API key.
- **Read-only enforcement**: `--dangerously-skip-permissions` (required for
  scripted use) with `--tools "Read,Grep,Glob" --strict-mcp-config`. No tool in
  that set can write, and strict MCP config keeps write-capable MCP tools out.
  Never allowlist Bash for a read-only run.
- **Output**: `--output-format json` returns an envelope; the schema object is
  at `.structured_output` (`.result` holds the same JSON as a string,
  `.usage`/`.total_cost_usd` carry cost). Pair with `--json-schema <string>`.
- **Stdin**: `< /dev/null` (`< NUL` on Windows cmd/PowerShell) on every call
  that does not pipe input; `claude -p` reads stdin to EOF and hangs on an
  open pipe. Send stderr to a file
  (`ERR_FILE=$(mktemp)`, `2>"$ERR_FILE"`), never to `/dev/null`. A failed call puts its
  cause on stderr or on stdout, so show both.
- **Hidden flags**: `--system-prompt-file` and `--append-system-prompt-file`
  are absent from `--help` but supported (a missing-value probe says
  `argument missing`, not `unknown option`).
- **Working directory**: no `-C`; `cd` first.
- **Caps & timeout**: pass neither `--max-budget-usd` nor `--max-turns`;
  uncapped with a 30-min harness failsafe and campaign accounting per
  `shared-cli-review.md`.

## Second Opinion (read-only)

```bash
PROMPT="Your prompt here"
# Redact per shared-cli-review.md, then:
ERR_FILE=$(mktemp)
OUT=$(cd /path/to/project && claude -p \
  --no-session-persistence --dangerously-skip-permissions \
  --tools "Read,Grep,Glob" --strict-mcp-config \
  ${CLAUDE_MODEL:+--model "$CLAUDE_MODEL"} ${CLAUDE_EFFORT:+--effort "$CLAUDE_EFFORT"} \
  < "$REDACTED_PAYLOAD_FILE" 2>"$ERR_FILE"); RC=$?
printf '%s\n' "$OUT"
[ "$RC" -eq 0 ] && [ -n "$OUT" ] || { echo "claude failed (exit $RC)" >&2; tail -n 20 "$ERR_FILE" >&2; }
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE" "$ERR_FILE"
```

Free-form text, no `--json-schema`. Name paths in the prompt to focus it.

## Code Review (read-only)

**Step 1**: set the review directory, scope and base per
[`review-targeting.md`](../using-razorback/references/review-targeting.md).

**Step 2: Export tree, redact, and package bundle** (128 KiB artifact rule in `shared-cli-review.md`):

```bash
BUNDLE=$("$SKILL_DIR/../security-review/scripts/prepare-review-bundle" \
  --project-dir "$DIR" --scope "$SCOPE" --base "$USER_BASE" ${FOCUS:+--focus "$FOCUS"}) || exit 1
eval "$BUNDLE"
```

**Step 3: Send with schema**

`--json-schema` takes a JSON string. Strip `$schema` from the canonical file:
the `--json-schema` validator rejects it (`no schema with key or ref`).

```bash
SCHEMA_JSON=$(jq -c 'del(."$schema")' < "$SKILL_DIR/../codex-cli/schemas/review-output.schema.json")
RESULT_FILE=$(mktemp); NORMALIZED_RESULT_FILE=$(mktemp); ERR_FILE=$(mktemp)
cd "$REVIEW_ROOT" && claude -p \
  --safe-mode \
  --no-session-persistence --dangerously-skip-permissions \
  --output-format json --json-schema "$SCHEMA_JSON" \
  --tools "Read,Grep,Glob" --strict-mcp-config \
  ${CLAUDE_MODEL:+--model "$CLAUDE_MODEL"} ${CLAUDE_EFFORT:+--effort "$CLAUDE_EFFORT"} \
  ${CLAUDE_FALLBACK_MODEL:+--fallback-model "$CLAUDE_FALLBACK_MODEL"} \
  < "$REVIEW_PROMPT_FILE" 2>"$ERR_FILE" > "$RESULT_FILE"
"$SKILL_DIR/../codex-cli/scripts/validate-review-output" "$RESULT_FILE" > "$NORMALIZED_RESULT_FILE" \
  || { echo "Claude did not return a completed review" >&2; tail -n 20 "$ERR_FILE" >&2; tail -c 2000 "$RESULT_FILE" >&2; exit 1; }
cd - >/dev/null
rm -f -- "$REVIEW_PROMPT_FILE" "$RESULT_FILE" "$ERR_FILE"; rm -rf -- "$REVIEW_ROOT"
jq '.findings[]?' < "$NORMALIZED_RESULT_FILE"
```

Accept only the normalized output in `$NORMALIZED_RESULT_FILE`; it lives outside `$REVIEW_ROOT`, so the cleanup keeps it.

## Adversarial Review

Run Code Review with two deltas:

1. In Step 2, pass `--instruction "Perform an adversarial review of the complete code-change bundle. Return only the required completion schema with review_completed=true, files_inspected, commands_run, and concrete file/line evidence."` to `prepare-review-bundle`.
2. In Step 3, render the shared adversarial template into a system prompt file before `claude -p`:

```bash
SYSTEM_PROMPT_FILE=$(mktemp)
"$SKILL_DIR/scripts/render-system-prompt" "$SKILL_DIR/../codex-cli/adversarial-prompt.txt" > "$SYSTEM_PROMPT_FILE" \
  || { rm -f -- "$SYSTEM_PROMPT_FILE"; echo "system prompt render failed" >&2; exit 1; }
# Before the stdin redirect in Step 3:
  --system-prompt-file "$SYSTEM_PROMPT_FILE" \
```

Add `"$SYSTEM_PROMPT_FILE"` to the Step 3 cleanup. Never pass the template
itself: its `{{TARGET_LABEL}}`, `{{USER_FOCUS}}`, and `{{REVIEW_INPUT}}`
placeholders would reach Claude unfilled. The render points each one at the
user message, because a system prompt file skips outbound redaction.

## Sessions & Troubleshooting

Persistent sessions, other projects, `--plugin-dir`, and error recovery live in [`references/troubleshooting.md`](references/troubleshooting.md).
