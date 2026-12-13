---
name: agy-cli
description: Runs Antigravity (agy, Google Gemini) headless for reviews, second opinions, and delegated tasks with redaction. Use when asked to "ask agy", "agy review", "delegate to agy", or for Antigravity/AGY/Google/Gemini. Not for convergence loops (razorback:cross-model-convergence).
---

# Antigravity CLI

Second opinions, code review, adversarial review, and delegation to Google
Gemini models through `agy`. Read
[`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md) before the first call:
policy gate, redaction, payload transport, uncapped/failsafe rules, completion
contract, and evaluation rules live there. Provider for this skill: `google`
(policy check in razorback:security-review). Other models: razorback:codex-cli
(default when none is named), razorback:claude-cli, razorback:grok-cli.

## Running These Recipes

Run every recipe in ONE shell invocation starting with `SKILL_DIR=<this skill's directory>` and `set -u` (shell variables do not survive between harness tool calls; full rules in [`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md)).

## Pre-flight

**Requires:** `agy`, `git`, `jq`, and Node.js on `PATH`; the bundled redaction and validation helpers run on Node.js. Check with `command -v git jq node`.

`agy models` (keep stderr). Model list and exit 0: ready. Exit 127: install
`agy` on `PATH`. Other non-zero or network error: run `agy` interactively to
refresh credentials (session lives in `~/.gemini/antigravity-cli/`).

These recipes were checked against agy 1.5.18. After `agy update`, read
`agy changelog` and `agy --help` before you trust a flag from memory.

## Defaults

- **Model / effort**: inherit;
  `--model <MODEL>` and `--effort low|medium|high|xhigh|max` only on explicit choice.
  Set `AGY_MODEL` / `AGY_EFFORT` and let `${VAR:+--flag "$VAR"}` add the flag.
  `agy models` prints the ids. The list also holds models from other vendors
  (Claude, GPT-OSS); use one only when the policy also allows that vendor.
- **Prompt**: `-p, --print <PROMPT>` (alias `--prompt`) for a string argument.
  For a file or pipe, omit `-p` and redirect stdin (`agy < FILE`); `-p` with
  no value fails with `flag needs an argument: -p`.
- **Sandbox**: `--sandbox` runs shell commands with terminal restrictions
  enabled: a read-only file system outside the working directory and no
  network. Use it for second opinion and review. Omit it for delegation.
- **Read-only is not enforced**: on agy 1.5.18 the file write tool wrote
  outside the working directory under `--sandbox`, and agy reran a blocked
  shell command outside the sandbox. `--mode plan` did not stop writes, and it
  has no effect with `--disable-slash-commands`. Two measures limit the damage:
  - `--settings '{"permissions":{"deny":["write_file(/)"]}}'` on second opinion
    and review. The settings apply to this run only, and the deny rule blocks
    the file write tool on every path, with `--dangerously-skip-permissions`
    too.
  - A review runs in the disposable `$REVIEW_ROOT`. After a second opinion,
    run `git status --short` and revert any change agy made.
- **`--dangerously-skip-permissions`** on every headless tool-using run:
  headless mode cannot prompt. Since agy 1.5.7 an account with Auto mode
  approves most tool calls itself. An account without Auto mode still ends the
  run with no output when a tool call needs a permission, because the call is
  auto-denied. This flag makes every call auto-approve, so both accounts
  behave the same.
- **`--disable-slash-commands`** in print mode so prompt text is never parsed
  as a slash command or skill expansion.
- **Structured output**: `--json-schema '<JSON>'` (a JSON string or a path to
  a schema file) plus `--output-format json` returns an envelope with
  `.structured_output`, `.response`, `.status` (`SUCCESS` or `ERROR`),
  `.usage`, `.num_turns`, `.duration_seconds`, `.conversation_id`. Older agy
  versions rejected `$schema` and `enum: [true]` on booleans; agy 1.5.18
  accepted both in one check. Keep the filter, it is safe on every version:
  `jq -c 'del(."$schema") | .properties.review_completed = {"type": "boolean"}'`.
- **Working directory**: shell cwd; `cd` first. `--add-dir <DIR>` exposes
  extra directories.
- **Stderr**: keep it. **stdin**: `< /dev/null` (`< NUL` on Windows) on `-p`
  calls; `< "$REVIEW_PROMPT_FILE"` when piping.
- **Caps & timeout**: uncapped (no `--max-turns`) with the 30-min harness
  failsafe and campaign accounting per `shared-cli-review.md`, plus
  `--print-timeout 30m`. Since 1.5.3, agy waits with no limit by default
  (`0s`); older versions stopped at 5 minutes. Never lower either bound.

## Second Opinion (read-only)

```bash
PROMPT="Your prompt here"
# Redact per shared-cli-review.md (sets REDACTED_PROMPT), then:
cd /path/to/project && agy -p "$REDACTED_PROMPT" \
  --sandbox --dangerously-skip-permissions --disable-slash-commands \
  --settings '{"permissions":{"deny":["write_file(/)"]}}' \
  ${AGY_MODEL:+--model "$AGY_MODEL"} ${AGY_EFFORT:+--effort "$AGY_EFFORT"} \
  < /dev/null
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE"
git status --short
```

`git status --short` must show the same state as before the call.

## Code Review (read-only)

**Step 1**: resolve `$DIFF`, `$TARGET`, `$RANGE`, and foreground/background per
[`review-targeting.md`](../using-razorback/references/review-targeting.md).

**Step 2: Export tree, redact, and package bundle** (128 KiB artifact rule in `shared-cli-review.md`):

```bash
BUNDLE=$(printf '%s' "$DIFF" | "$SKILL_DIR/../security-review/scripts/prepare-review-bundle" \
  --target "$TARGET" ${RANGE:+--range "$RANGE"} ${FOCUS:+--focus "$FOCUS"}) || exit 1
eval "$BUNDLE"
```

**Step 3: Send with schema** (prompt on stdin, no `-p`)

```bash
SCHEMA_JSON=$(jq -c 'del(."$schema") | .properties.review_completed = {"type": "boolean"}' < "$SKILL_DIR/../codex-cli/schemas/review-output.schema.json")
RESULT_FILE=$(mktemp); NORMALIZED_RESULT_FILE=$(mktemp); STDERR_FILE=$(mktemp)
trap 'rm -f "$REVIEW_PROMPT_FILE" "$RESULT_FILE" "$NORMALIZED_RESULT_FILE" "$STDERR_FILE"; rm -rf "$REVIEW_ROOT"' EXIT

AGY_STATUS=0
cd "$REVIEW_ROOT" && agy \
  --json-schema "$SCHEMA_JSON" --output-format json \
  --sandbox --dangerously-skip-permissions --disable-slash-commands \
  --settings '{"permissions":{"deny":["write_file(/)"]}}' \
  --print-timeout 30m \
  ${AGY_MODEL:+--model "$AGY_MODEL"} ${AGY_EFFORT:+--effort "$AGY_EFFORT"} \
  < "$REVIEW_PROMPT_FILE" > "$RESULT_FILE" 2> "$STDERR_FILE" || AGY_STATUS=$?
cat "$STDERR_FILE" >&2
[ "${AGY_STATUS:-0}" -eq 0 ] || { echo "Antigravity review invocation failed" >&2; exit 1; }
"$SKILL_DIR/../codex-cli/scripts/validate-review-output" "$RESULT_FILE" > "$NORMALIZED_RESULT_FILE" \
  || { echo "Antigravity did not return a completed review" >&2; exit 1; }
cat "$NORMALIZED_RESULT_FILE"
```

Accept only the normalized output (`validate-review-output RESULT_FILE`).

## Adversarial Review

Run Code Review with `--instruction "$ADVERSARIAL_INSTRUCTION"` (rendered from
`"$SKILL_DIR/../codex-cli/adversarial-prompt.txt"` per `shared-cli-review.md`,
omitting `--focus`) in Step 2; Step 3 is unchanged.

## Delegate a Task

```bash
PROMPT="Task instructions. Apply changes directly."
# Redact per shared-cli-review.md, then:
cd /path/to/project && agy -p "$REDACTED_PROMPT" \
  --dangerously-skip-permissions --disable-slash-commands \
  ${AGY_MODEL:+--model "$AGY_MODEL"} ${AGY_EFFORT:+--effort "$AGY_EFFORT"} \
  < /dev/null
rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE"
```

No `--sandbox` and no deny rule, so agy can write files and run build/test
commands. The read-only measures in Defaults apply to second opinion and
review only; never add them to a delegated task.

## Sessions & Troubleshooting

Conversation resumption (`-c`, `--conversation`/`-r`/`--resume`), other projects, and error recovery live in [`references/troubleshooting.md`](references/troubleshooting.md).
