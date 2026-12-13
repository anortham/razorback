---
name: grok-cli
description: Runs Grok (xAI, grok -p) headless for reviews, second opinions, and delegated tasks with redaction. Use when asked to "ask grok", "grok review", "delegate to grok", or for a Grok/xAI perspective. Not for convergence loops (razorback:cross-model-convergence).
---

# Grok CLI

Second opinions, code review, adversarial review, and delegation to xAI
models through `grok -p`. Read
[`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md) before the first call:
policy gate, redaction, payload transport, uncapped/failsafe rules, completion
contract, and evaluation rules live there. Provider for this skill: `xai`
(policy check in razorback:security-review). Other models: razorback:codex-cli
(default when none is named), razorback:claude-cli, razorback:agy-cli.

Two Grok-specific rules: never pass `--json-schema` on the review pass (a
schema-constrained call ends after one turn with no tool use and no findings;
structure the result in a second pass on the same session), and never discard
stderr.

## Running These Recipes

Run every recipe in ONE shell invocation starting with `SKILL_DIR=<this skill's directory>` and `set -u` (shell variables do not survive between harness tool calls; full rules in [`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md)).

## Pre-flight Check

**Requires:** `grok`, `git`, `jq`, `uuidgen`, and Node.js on `PATH`; the bundled redaction and validation helpers run on Node.js. Check with `command -v git jq uuidgen node`.

`grok models` is a full CLI start, not an auth status command (there is no
`grok auth status`). When the binary runs it always prints a model list and
exits 0; the login line on stdout is the only auth signal. Keep stderr.

```bash
GROK_BIN=$(command -v grok || true)
: "${GROK_BIN:=$HOME/.local/bin/grok}"
[ -x "$GROK_BIN" ] || GROK_BIN="$HOME/.grok/bin/grok"
"$GROK_BIN" models
```

When `grok` is not on `PATH`, start each recipe with the three `GROK_BIN` lines and call `"$GROK_BIN"` wherever a recipe says `grok`.

| stdout / result | Meaning | What to do |
|---|---|---|
| `You are logged in with grok.com.` | Ready | Proceed |
| `You are not authenticated.` and `~/.grok/auth.json` exists | This process cannot see credentials (sandbox, wrong `HOME`) | Do **not** run `grok login`. Re-run from a shell that can read `~/.grok/auth.json`. |
| `You are not authenticated.` and `~/.grok/auth.json` is missing | No session on disk | Run `grok login` (`--oauth` default, `--device-auth` on a headless host). |
| `command not found` / exit 127 | Binary missing or not on `PATH` | Try `~/.local/bin/grok` and `~/.grok/bin/grok`. Do **not** run `grok login`. |
| empty stdout, timeout, or a network/settings error | Probe failed | Keep stderr. Retry once. Do **not** run `grok login`. |

## Defaults

- **Model / reasoning**: inherit; `-m, --model`
  and `--reasoning-effort` (alias `--effort`) only on explicit choice. Set
  `GROK_MODEL` / `GROK_EFFORT` and let `${VAR:+--flag "$VAR"}` add the flag.
- **Sandbox**: `--sandbox <PROFILE>`. On Grok 1.0.13 built-in profiles are
  `off`, `workspace`, `devbox`, `read-only`, and `strict`. There is no
  built-in `none` or `danger-full-access` profile. `read-only` for second
  opinion; `workspace` for delegation; `workspace` plus `--tools "Read,Grep,Glob"`
  for review (see Step 3).
- **Headless prompt**: `-p, --single <PROMPT>` or `--prompt-file <PATH>`,
  never both (`grok -p --prompt-file FILE` exits 2 with
  `a value is required for '--single <PROMPT>'`).
- **`--always-approve`** (alias `--yolo`, `--permission-mode bypassPermissions`)
  on every headless run, including read-only ones. Without it any shell form
  outside Grok's small allowlist resolves as `permission_cancelled`: the whole
  turn is cancelled, the process often exits 0, and stdout is empty. Sandbox
  and approvals are orthogonal; `--sandbox read-only` still blocks writes.
- **Working directory**: `--cwd <CWD>`.
- **Structured output**: `--json-schema '<JSON>'` implies `--output-format
  json`; use it only on the structuring pass.
- **Stderr**: Grok 1.0.13 puts banners and startup failures on stderr, so
  stdout/JSON remains clean while stderr must remain available. Never send
  stderr to the null device on any recipe.
- **stdin**: `grok -p` does not block on stdin, but keep `< /dev/null`
  (`< NUL` on Windows) on non-piped calls.
- **Caps & timeout**: pass no `--max-turns` or other ceiling; uncapped with a
  30-min harness failsafe and campaign accounting per `shared-cli-review.md`.

## Recipes

### Second Opinion (read-only)

```bash
PROMPT="Your prompt here"
# Redact per shared-cli-review.md (sets REDACTED_PROMPT), then:
grok -p "$REDACTED_PROMPT" --sandbox read-only --always-approve --cwd /path/to/project < /dev/null
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE"
```

### Code Review (read-only)

**Step 1**: resolve `$DIFF`, `$TARGET`, `$RANGE`, and foreground/background per
[`review-targeting.md`](../using-razorback/references/review-targeting.md).

**Step 2: Export tree, redact, and package bundle** (128 KiB artifact rule in `shared-cli-review.md`):

```bash
BUNDLE=$(printf '%s' "$DIFF" | "$SKILL_DIR/../security-review/scripts/prepare-review-bundle" \
  --target "$TARGET" ${RANGE:+--range "$RANGE"} ${FOCUS:+--focus "$FOCUS"}) || exit 1
eval "$BUNDLE"
```

`--prompt-file` is prompt transport, not a review-artifact mechanism (never
reload an artifact over 128 KiB into `--prompt-file`). Tool use is not
completion proof; `validate-review-output RESULT_FILE` in Step 4 decides.

**Step 3: Review pass (no `--json-schema`)**

With a schema, Grok answers in one turn (`num_turns: 1`, zero tool calls, a
future-tense summary, `findings: []`, the bundle as its only evidence),
regardless of payload size. Use `--sandbox workspace` with
`--tools "Read,Grep,Glob"`: `read-only` and `strict` carry a container-runtime
deny list and refuse to start on hosts where a denied socket path cannot be
resolved, and the reviewer holds no write tool inside a throwaway export
anyway.

```bash
REVIEW_SESSION_ID=$(uuidgen)
RESULT_FILE=$(mktemp); NORMALIZED_RESULT_FILE=$(mktemp); STDERR_FILE=$(mktemp)
trap 'rm -f "$REVIEW_PROMPT_FILE" "$RESULT_FILE" "$NORMALIZED_RESULT_FILE" "$STDERR_FILE"; rm -rf "$REVIEW_ROOT"' EXIT

GROK_STATUS=0
grok --prompt-file "$REVIEW_PROMPT_FILE" \
  --session-id "$REVIEW_SESSION_ID" \
  --sandbox workspace --tools "Read,Grep,Glob" --always-approve \
  --cwd "$REVIEW_ROOT" --output-format json \
  ${GROK_MODEL:+--model "$GROK_MODEL"} ${GROK_EFFORT:+--effort "$GROK_EFFORT"} \
  < /dev/null > "$RESULT_FILE" 2> "$STDERR_FILE" || GROK_STATUS=$?
cat "$STDERR_FILE" >&2
if grep -Eiq 'sandbox profile resolve failed|runtime-socket|denied paths unprotected|missing or unusable .?bwrap.?' "$STDERR_FILE"; then
  echo "Grok sandbox startup failed before a session was created" >&2; exit 1
fi
[ "${GROK_STATUS:-0}" -eq 0 ] || { echo "Grok review invocation failed before completion validation" >&2; exit 1; }
if [ "$(jq -r '.num_turns // 0' < "$RESULT_FILE")" -lt 2 ]; then
  echo "Grok answered in one turn without inspecting anything — not a review" >&2; exit 1
fi
```

**Step 4: Structuring pass** (resume the same session; one turn is correct
here). Omit `--sandbox` on resume: Grok reuses the session's profile and
refuses a different one.

```bash
SCHEMA_JSON=$(jq -c 'del(."$schema")' < "$SKILL_DIR/../codex-cli/schemas/review-output.schema.json")
STRUCTURE_FILE=$(mktemp); REDACTED_STRUCTURE_FILE=$(mktemp)
printf '%s' "Return your completed review as JSON matching the required schema. Use only the findings you already established. Set review_completed=true, list the repository files you inspected in files_inspected, and give concrete file/line evidence. Do not start a new review." > "$STRUCTURE_FILE"
"$SKILL_DIR/../security-review/scripts/redact-outbound" < "$STRUCTURE_FILE" > "$REDACTED_STRUCTURE_FILE" \
  || { rm -f -- "$STRUCTURE_FILE" "$REDACTED_STRUCTURE_FILE"; echo "outbound redaction failed" >&2; exit 1; }

STRUCTURE_STATUS=0
grok -r "$REVIEW_SESSION_ID" --prompt-file "$REDACTED_STRUCTURE_FILE" \
  --always-approve --cwd "$REVIEW_ROOT" --json-schema "$SCHEMA_JSON" \
  < /dev/null > "$RESULT_FILE" 2> "$STDERR_FILE" || STRUCTURE_STATUS=$?
cat "$STDERR_FILE" >&2
rm -f -- "$STRUCTURE_FILE" "$REDACTED_STRUCTURE_FILE"
[ "${STRUCTURE_STATUS:-0}" -eq 0 ] || { echo "Grok structuring pass failed: no resumable session, or the resume errored" >&2; exit 1; }
"$SKILL_DIR/../codex-cli/scripts/validate-review-output" "$RESULT_FILE" > "$NORMALIZED_RESULT_FILE" \
  || { echo "Grok did not return a completed review" >&2; exit 1; }
cat "$NORMALIZED_RESULT_FILE"
```

Envelope: `.structuredOutput`, `.text`, `.usage`, `.total_cost_usd`. Accept
only the output of `validate-review-output RESULT_FILE`.

### Standalone Review Completion

A standalone review predeclares in `razorback:managing-review-campaigns`:
`evidence_target: external-reviewed`, `external_invocation_budget: 2`,
`max_rounds: 2`. The free-form pass is 1/2 and the structuring pass is 2/2;
the structuring pass is not a retry and buys no discovery. The first call
names the session with `--session-id`; the second call resumes that exact session
with `-r`. A successful exit does not prove a session exists; let the resume
fail loudly. A rejected result closes the campaign `blocked` or
`capped` at 2/2. No third call, and a fresh sweep is never the answer.

A sandbox startup failure creates no session, so the campaign is terminal there
and the same-session continuation cannot be used. `grok inspect` reports
configuration; it is not a sandbox capability probe. Only a new explicit
user-approved campaign may fall back to `--sandbox off` (see
`references/troubleshooting.md` for sandbox failure classification).

### Adversarial Review

Run Code Review with `--instruction "$ADVERSARIAL_INSTRUCTION"` (rendered from
`"$SKILL_DIR/../codex-cli/adversarial-prompt.txt"` per `shared-cli-review.md`,
omitting `--focus`) in Step 2. Steps 3-4 unchanged, except the structuring
prompt says "Return your completed adversarial review as JSON ...".

### Delegate a Task

```bash
PROMPT="Task instructions. Apply changes directly."
# Redact per shared-cli-review.md, then:
grok -p "$REDACTED_PROMPT" --sandbox workspace --always-approve --cwd /path/to/project < /dev/null
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE"
```

Add `-w, --worktree [<NAME>]` (`--worktree-ref <REF>`) for an isolated worktree.

## Sessions & Troubleshooting

Persistent sessions (`-c`/`-r`), other projects, sandbox failure classification, and error recovery live in [`references/troubleshooting.md`](references/troubleshooting.md).
