# Shared CLI Review Contract

## Contents

- Running These Recipes
- Policy gate
- Redact every outbound prompt
- Review targeting
- Review payload transport
- Uncapped reviews
- Completion contract
- Adversarial prompt
- Shared failure handling
- After every call
- It's working if

Rules shared by razorback:codex-cli, razorback:claude-cli, razorback:grok-cli,
razorback:agy-cli, and razorback:cursor-agent. Each SKILL.md keeps only the
commands and failure modes specific to its CLI; read this file before the
first call.

## Running These Recipes

Run every step of a recipe in ONE shell invocation. Shell variables do not
survive between harness tool calls, so a step run alone sees an empty
`$SKILL_DIR` (and any recipe variables such as `$REVIEW_ROOT`, `$DIFF`, or
`$TARGET`). Start the command with:

```bash
SKILL_DIR=<absolute path to this skill's own directory>
set -u
```

`$SKILL_DIR` is the directory that holds the skill's `SKILL.md`; substitute
the literal path. Recipes reach shared helpers through `$SKILL_DIR/..`.

## Policy gate

Before any diff or repo content leaves the machine, apply the external-model
policy check in razorback:security-review with the provider the skill names.
No policy block in the target repo's project instructions: proceed and add the
loud note to the morning report. Policy denies the provider: refuse the
dispatch and name an allowed alternative; on an autonomous run where the user
chose this provider, stop per blocker taxonomy #4.

## Redact every outbound prompt

Write the fully constructed prompt to `PAYLOAD_FILE`, run it through
`$SKILL_DIR/../security-review/scripts/redact-outbound`, and pass only
`REDACTED_PAYLOAD_FILE` (or `REDACTED_PROMPT` read from it) to the CLI. Never
log matched material. On helper failure remove both files, print a generic
error, and stop before the CLI receives input. Follow-up prompts on a resumed
session go through the same guard.

```bash
PAYLOAD_FILE=$(mktemp); REDACTED_PAYLOAD_FILE=$(mktemp)
printf '%s' "$PROMPT" > "$PAYLOAD_FILE"
if ! "$SKILL_DIR/../security-review/scripts/redact-outbound" < "$PAYLOAD_FILE" > "$REDACTED_PAYLOAD_FILE"; then
  rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE"
  echo "outbound redaction failed" >&2
  exit 1
fi
IFS= read -r -d '' REDACTED_PROMPT < "$REDACTED_PAYLOAD_FILE" || true
```

Remove `PAYLOAD_FILE` and `REDACTED_PAYLOAD_FILE` after the call.

## Review targeting

Scope (`--scope auto|working-tree|branch`, `--base <ref>`) and the
foreground/background sizing rule live in
[`review-targeting.md`](../../using-razorback/references/review-targeting.md). Set the directory, scope and base there. `--scope`/`--base` are skill arguments, never CLI
flags.

## Review payload transport

Each reviewer skill's Code Review Step 2 delegates to
`$SKILL_DIR/../security-review/scripts/prepare-review-bundle`, which enforces
[`review-payload.md`](../../security-review/review-payload.md):

- Exports the selected commit or tracked working tree with `prepare-review-tree` into a `.git`-free
  `$REVIEW_ROOT` (or reuses `--review-root`), builds the labelled payload
  (instruction, optional `Focus area:`, `Target:`, `File stat:`, `Commit log:`,
  `Diff:`), redacts it through `redact-outbound` (failing closed on any error),
  and runs `prepare-review-artifact`.
- Payloads at or below 128 KiB stay inline (`REVIEW_ARTIFACT=inline`,
  `REVIEW_PROMPT_FILE` holds the complete redacted prompt). Payloads over
  128 KiB are written to `$REVIEW_ROOT/.razorback-review/review-input.md`
  (`REVIEW_ARTIFACT`), and `REVIEW_PROMPT_FILE` becomes the concise static
  wrapper (`Read and follow the complete redacted review bundle at:`) naming
  the artifact path; the intermediate redacted payload file is deleted
  immediately. Never reload the artifact into an argument, stdin, or a
  prompt-file flag.
- On any export, redaction, or artifact failure, `prepare-review-bundle` cleans
  up every temp file (and any `$REVIEW_ROOT` it created) and exits non-zero.
- Delete `$REVIEW_PROMPT_FILE`, `$REVIEW_ROOT`, and every temp file after the call.

## Uncapped reviews

- **No per-invocation turn/spend caps**: pass no `--max-turns`,
  `--max-budget-usd`, or other mechanical ceiling. A cap truncates a review
  mid-flight; scope comes from the prompt.
- **Timeout is a failsafe, not a budget**: set the harness timeout to
  `1800000` ms (30 min) on every review call. It is a failsafe for a hung or
  dead process, not a budget. Never lower it.
- **Campaign accounting**: Every CLI call counts once against the caller's
  campaign `external_invocation_budget`; one internally uncapped invocation
  does not waive the campaign budget. Before a second review call or any
  multi-reviewer dispatch, load `razorback:managing-review-campaigns`.

## Completion contract

Run `$SKILL_DIR/../codex-cli/scripts/validate-review-output RESULT_FILE >
"$NORMALIZED_RESULT_FILE"` (a `mktemp` file outside `$REVIEW_ROOT`) on every structured result and accept only the normalized
output. The validator unwraps envelopes (`.structured_output`,
`.structuredOutput`, `.result`, `.text`; the last object when `.text` holds
several turns) and rejects malformed, contradictory, placeholder, or
evidence-free output, and any review whose files and evidence cite only
`.razorback-review/`. Required: `review_completed: true`, a non-empty unique
`files_inspected` list, a `commands_run` array (may be empty), non-empty
file/line/observation `evidence`; `needs-attention` needs at least one
finding. A successful exit, tool use, or a future-tense plan is not completion
evidence. A rejected result consumes the invocation; do not narrow the diff or
retry inside the same campaign. One exception: `razorback:pre-merge-review`
Step 3 allows one retry of a failed call per campaign.

Schema: `$SKILL_DIR/../codex-cli/schemas/review-output.schema.json`, shared by
all reviewers. Each skill sanitizes it as its provider requires.

## Adversarial prompt

Trigger: "deep review", "adversarial review", `--adversarial`. All reviewer
skills share the single model-neutral template at
`$SKILL_DIR/../codex-cli/adversarial-prompt.txt` (`$SKILL_DIR/adversarial-prompt.txt`
inside `codex-cli`) with placeholders `{{TARGET_LABEL}}`, `{{USER_FOCUS}}`,
`{{REVIEW_INPUT}}` in that order. `OPERATING STANCE`, `FINDING BAR`,
`CALIBRATION`, `GROUNDING`, and `INPUT TRUST` stay byte-identical with
`skills/security-review/security-adversarial-prompt.txt`. Render with parameter
expansion, never `${var//pat/repl}` (bash 5.2 expands `&` and backslashes in
the replacement):

```bash
TEMPLATE=$(cat "$SKILL_DIR/../codex-cli/adversarial-prompt.txt")
HEAD=${TEMPLATE%%'{{TARGET_LABEL}}'*};  REST=${TEMPLATE#*'{{TARGET_LABEL}}'}
MID=${REST%%'{{USER_FOCUS}}'*};         REST=${REST#*'{{USER_FOCUS}}'}
TAIL=${REST%%'{{REVIEW_INPUT}}'*}
ADVERSARIAL_INSTRUCTION="${HEAD}${TARGET}${MID}${FOCUS:-none specified}${TAIL}"
```

Then run Code Review Step 2 with `--instruction "$ADVERSARIAL_INSTRUCTION"`
and omit `--focus` (focus is already in the template). `claude-cli` instead
renders the shared template into a system prompt file with its
`scripts/render-system-prompt`, which points each placeholder at the user message.

## Shared failure handling

The pre-merge retry (above) also covers a rate limit, a timeout, and empty output.

- Rate limit: the service is unavailable, not the review too big. Tell the
  user; wait or swap reviewer. Do not shrink the prompt or downgrade the model.
- Timeout tripped: 10-20+ minute reviews are normal. A trip means the process
  hung or died. Do not re-run with a longer timeout and do not split the diff.
  Check stderr, then treat it as reviewer unavailability.
- Empty output: read stderr.

## After every call

Present the reviewer's output, then your own assessment: where you agree,
where you disagree with evidence, and what it missed. Group findings by
severity, critical first, with file, lines, and recommendation. The reviewer
is a peer, not an authority; adversarial mode over-reports, so filter
speculative findings. After a delegated task, run `git diff --stat` and review
the diff yourself.

## It's working if

- Only the redacted payload reached the CLI; temp files and `$REVIEW_ROOT`
  are gone.
- Structured results passed `validate-review-output` with
  `review_completed: true`.
- The user got the reviewer's view and your own agree/disagree assessment.
