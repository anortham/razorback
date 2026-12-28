---
name: pre-merge-review
description: Runs the chosen external reviewer (codex or claude) on a finished branch and fixes confirmed findings. Use when a pre-merge reviewer was selected, before razorback:finishing-a-development-branch.
---

# Pre-Merge External Review

The chosen reviewer (codex / claude) gets one general adversarial pass and one security pass over the full branch diff: two invocations, plus at most one retry of a failed call. Each pass gives one result; fixes get local confirmation without a post-fix external re-review. The lead verifies every finding against current source, classifies it, then fixes, dismisses with a written reason, or flags it for human judgment, and emits the morning-report block.

**REQUIRED SUB-SKILL:** razorback:managing-review-campaigns.

## Pre-conditions

Called by `razorback:executing-plans` Step 3 and `razorback:subagent-driven-development` Step 4a. Skip entirely when the reviewer choice is `none`, or when blockers left no code change on the branch. Abort and surface the gap when any of these fails:

- `git`, `tar`, and Node.js are on `PATH` (the bundled helpers run on Node.js); a `claude` review also needs `jq`.
- All plan tasks are complete or recorded as `not complete`; the verification ledger has passing `affected-change` (whole branch diff) and `security-secrets` entries for HEAD, or the caller runs them now (`none declared` skips the scan). An `affected-change` run that fails only on a failure the base already has counts as passing here: prove the four rules in Step 1 of `razorback:finishing-a-development-branch` now, and record the ids and the base commit in the ledger. The branch gate is not a pre-condition: it runs once, in `razorback:finishing-a-development-branch`, after the fixes from this review.
- Reviewer is `codex` or `claude`.
- External-model policy check in razorback:security-review passes: provider (`codex` → `openai`, `claude` → `anthropic`) allowed and reviewer listed in `Reviewer choices permitted:`. When no external-model policy block exists, proceed and add the loud morning-report note.

## Campaign Setup

Emit the immutable `REVIEW CAMPAIGN` block per `razorback:managing-review-campaigns` before either external call, with these pre-merge fields: `scope: full branch diff against merge base`, `workflow: pre-merge`, `participants: lead, <chosen reviewer>`, `required_reviewers: <chosen reviewer>`, `evidence_target: external-reviewed`, `severity_floor: medium`, `discovery_scopes: general, security`, `external_invocation_budget: 3` (two passes and one retry), `max_rounds: 2`, `round: 0/2`, `external_invocations: 0/3`.

A dispatch consumes its invocation even when output is unusable. A required reviewer that fails either pass closes the campaign `blocked`, unless the one retry in Step 3 cures it.

## Step 1: Build diff + review tree

`SKILL_DIR` is this skill's own directory, the base directory the host names when it loads the skill. Shell variables do not survive between tool calls, so set `SKILL_DIR=<that absolute path>` at the start of each shell command that runs a script. Run Steps 1-3 in one shell command, or carry each variable into the next.

Set PLAN_BASE from the plan's `**Base branch:**` line. When the plan has none and the script prints a `note:`, follow Step 2 of `razorback:finishing-a-development-branch`. A branch that already has a remote copy or a PR gets the same full-diff review; note it in the report. Carry BASE_BRANCH and BASE_SHA into the finish handoff. Inspect changed symbols, trace callers of changed public APIs, and identify relevant tests with native search and file reads; summarize that as `$SOURCE_EVIDENCE`. The external reviewer reads the bundle and the exported tree and reports missing evidence when they cannot support a conclusion.

```bash
BASE_RESULT=$(node "$SKILL_DIR/../using-razorback/scripts/review-base.mjs" . "${PLAN_BASE:-}") || exit 1
eval "$BASE_RESULT"
BRANCH=$(git rev-parse --abbrev-ref HEAD)
PROJECT_DIR=$(git rev-parse --show-toplevel)
REVIEW_REF=$(git rev-parse HEAD) || exit 1
DIFF=$(git diff "$BASE_SHA".."$REVIEW_REF" --no-ext-diff --no-textconv) || exit 1
[ -n "$DIFF" ] || { echo "No changes to review" >&2; exit 1; }
FILE_STAT=$(git diff --stat "$BASE_SHA".."$REVIEW_REF") || exit 1
COMMIT_LOG=$(git log --oneline "$BASE_SHA".."$REVIEW_REF") || exit 1
REVIEW_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/razorback-review-tree.XXXXXX")
if ! "$SKILL_DIR/scripts/prepare-review-tree" "$PROJECT_DIR" "$REVIEW_REF" "$REVIEW_ROOT" >/dev/null; then
  rm -rf -- "$REVIEW_ROOT"
  exit 1
fi
OUT_DIR=$(mktemp -d "${TMPDIR:-/tmp}/razorback-review-out.XXXXXX")
PLAN_PATH="docs/plans/<YYYY-MM-DD>-<feature>.md"
SOURCE_EVIDENCE="<compact summary of changed symbols, public-API references, and likely tests>"
```

`$OUT_DIR` holds the reviewer output of both passes, outside both `$PROJECT_DIR` and `$REVIEW_ROOT`. `prepare-review-tree` exports tracked content of the ref only (no `.git`, no untracked files, no symlinks that escape the root) and rejects an output path inside the repo. Include a user focus only when the plan carried one. Use the CLI's default model unless one was explicitly selected.

## Step 2: Dispatch two passes

Apply the razorback:security-review policy check and re-read the policy immediately before each pass; a denial fails closed (blocker taxonomy #4 on an autonomous run where the user chose this reviewer). Both passes run from `$REVIEW_ROOT` with the same CLI, the shared schema (`razorback:codex-cli` `schemas/review-output.schema.json`; claude strips `$schema`), no per-invocation turn/spend caps, and a `1800000` ms (30 min) hung-process failsafe per [`shared-cli-review.md`](../codex-cli/references/shared-cli-review.md). Dispatch the general pass, then the security pass:

1. **General pass** — adversarial prompt per the reviewer-prompts file. Record `external_invocations: 1/3` immediately after the call.
2. **Security pass** — `razorback:security-review` `security-adversarial-prompt.txt`, per the `## Security pass` section of the same file. Record `external_invocations: 2/3` immediately after (one more in each count after a retry).

Follow [`reviewer-prompts/codex.md`](reviewer-prompts/codex.md) (`codex-exec … -s read-only`) or [`reviewer-prompts/claude.md`](reviewer-prompts/claude.md) (`claude -p --safe-mode --tools "Read,Grep,Glob" --strict-mcp-config`, no `--max-turns`, no `--max-budget-usd`). The reviewer never edits code.

Count calls even when parsing later fails. Never dispatch a scope twice, except the one retry in Step 3. If a dispatch fails and no retry is left or allowed, record its stderr log, then `rm -rf -- "$REVIEW_ROOT" "$OUT_DIR"` before returning the blocker.

### Resume after compaction

Save the output and review paths, commit, base, reviewer and campaign counters before dispatch.
Restore that record and verify the live commit and policy before continuing.
Reuse the same output directory. Each adapter reserves its pass once, and the campaign has one retry.
After a validated general result, select only the security pass.
If both results exist, continue with classification. If dispatch is uncertain, report the gap and stop.
Never restart a campaign to replace missing evidence. The one exception is in `razorback:using-razorback` `references/run-recovery.md` step 3.

### Redact each pass payload

Build `$RENDERED_PROMPT` per the reviewer-prompts file (claude's `$DIFF_AND_CONTEXT`, codex's filled adversarial template) and pass it through `prepare-review-bundle`, which runs `redact-outbound` and applies [`review-payload.md`](../security-review/review-payload.md) (128 KiB artifact threshold and bounded static wrapper naming the artifact path inside `$REVIEW_ROOT`):

```bash
BUNDLE=$(printf '%s' "$RENDERED_PROMPT" | "$SKILL_DIR/../security-review/scripts/prepare-review-bundle" \
  --review-root "$REVIEW_ROOT" --payload-stdin) \
  || exit 1
eval "$BUNDLE"
```

When this command fails, clean up as Step 3 says: a valid result of the other pass may be in `$OUT_DIR`.

Use `$REVIEW_PROMPT_FILE` for one pass, then clean up the prompt file and any large artifact before building the next pass in the same `$REVIEW_ROOT`:
`rm -f -- "$REVIEW_PROMPT_FILE"; [ "$REVIEW_ARTIFACT" = inline ] || rm -f -- "$REVIEW_ARTIFACT"`.

### Step 3: Run and parse each pass

The reviewer-prompts file captures each pass directly to `$OUT_DIR/reviewer-output-$PASS.json` (`reviewer-output-general.json`, then `reviewer-output-security.json`) and validates it once with `validate-review-output` against `schemas/review-output.schema.json`, writing `$OUT_DIR/reviewer-normalized-$PASS.json`. Read the normalized files; do not validate a pass a second time.

Do not gate on `jq -e '.findings[]'`; it exits 4 on a valid empty array. Malformed, incomplete, or schema-invalid output consumes this pass's invocation, and so does a rate limit, a timeout, or empty stdout.

**One retry per campaign.** After the failed call has ended, remove its prompt file and run `rm -f -- "$REVIEW_ROOT/.razorback-review/review-input.md"`; a leftover artifact stops the next bundle. Then dispatch the same pass once more on the same commit, with a fresh prompt bundle and `RETRY=--retry` set for the adapter's command. A rate limit: wait first until the time the error gives, or 5 minutes when it gives none. Do not retry when the wait is longer than 60 minutes, when login fails, or when the pass already gave valid output: a result you do not like is not a failure. Name the retry and its cause in the report.

When the retry also fails, or none is allowed, the campaign is blocked. Reviewer unavailability (auth failure, rate limit, empty stdout, 30-min failsafe timeout, or schema violation / malformed output) maps to blocker taxonomy #1 (never #5): record `$OUT_DIR/reviewer-stderr-$PASS.log`, close the campaign `blocked`, and return to the caller's finish step. If the other pass gave valid output, take its findings through Steps 4 and 5 first (verify, fix, or report each one); they are paid for and may be real. Then load `razorback:finishing-a-development-branch` in the same turn: it runs the gate, commits the report with `Status: Blocked`, and does not push. Do not end the run here. A run of 10-20+ minutes is working, not stuck: when the host limits foreground commands, run each pass as its own background command and wait for it.

Merge both outputs into one list, tagging each finding `general` / `security`. Cost: claude sums `.total_cost_usd` and `.usage` across every call, including a failed one (`$OUT_DIR/first-reviewer-output-<pass>.json`; say "unknown" when it has no envelope); codex reports no per-request counts, so note the absence.

After both outputs are parsed (on a failure path, after you copied every valid finding into the report or ledger), run `rm -rf -- "$REVIEW_ROOT" "$OUT_DIR"` explicitly; do not rely on an `EXIT` trap surviving between harness calls. On a blocker, copy the stderr log into the blocker report first. This is practical reviewer isolation, not host-wide read confinement: a reviewer process can still read absolute host paths its CLI permits.

## Step 4: Verify and classify

Full protocol with examples: [`verification-protocol.md`](verification-protocol.md). Verify every finding against current source and classify:

| Class | Action |
|---|---|
| real-bug | Fix, mandatory |
| real-improvement | Fix unless it expands scope beyond the plan |
| false-positive | Dismiss with a written, evidence-citing reason |
| out-of-scope, high or critical | Flag for the user: real, not fixed, outside the plan |
| out-of-scope, other | Dismiss as "out of scope, listed in Next steps", and list it there |

Dedupe: both passes flagging the same file, lines, and root issue collapse into one `dual-flagged` finding; classify, fix, and count it once. No silent dismissals. A real finding whose fix needs human input (architecture, priority trade-off, security boundary) is flagged with a "why uncertain" note, not fixed.

## Step 5: Apply fixes

Write each fix test-first (`razorback:test-driven-development`), and reproduce the finding on the current HEAD. Carry protected paths into the brief and check them again after the fix. When a separate author wrote the test, use `parallel-lead-commit` even for one worker: the lead commits the test and the fix together. Fix small findings (about 20 lines or fewer) yourself, in one pass. For larger ones, with delegation: one fresh implementer per finding, or one per file when findings cluster, using [`fix-dispatch-prompt.md`](fix-dispatch-prompt.md); parallel only across disjoint files, and then in `parallel-lead-commit` mode: the workers do not stage or commit, and the lead commits each finding's files after it reads the diff. Without delegation: fix inline, one finding (or one file batch) at a time, using the same template as a checklist. Fresh workers carry no implementation-phase bias.

## Step 6: Local confirmation

Before you commit a fix, run the smallest project-defined scope that covers it and inspect only the fix diff. Do not run the branch gate here: the finish skill runs it once, on the final tree. No external reviewer is dispatched. On failure: diagnose, repair, and rerun the failing ids; attempts that do not converge are blocker taxonomy #5 (`razorback:using-razorback` `references/blocker-taxonomy.md`). Do not push a red branch.

## Step 7: Emit the summary

Fill every External review placeholder in `../finishing-a-development-branch/morning-report-template.md`: per-pass counts as returned, total after dedupe, fixed findings with commit SHAs and a one-line summary each, dismissed findings with a reason each, flagged findings with a why-uncertain each, and the one-line cost note. Then emit the terminal `REVIEW CAMPAIGN STATUS` block per `razorback:managing-review-campaigns` with `evidence: external-reviewed`, `round: <current>/2`, `external_invocations: <used>/3`, and `campaign_closed: yes`.

`campaign_closed: yes` is terminal; the caller hands the block to `finishing-a-development-branch` and dispatches no further reviewer.

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "One more review pass will catch what the fixes changed" | The retry is only for a call that failed. Fixes get local confirmation, never a re-review. |
| "Cap the reviewer so this run costs less" | A cap truncates the review mid-flight, and a truncated review gets re-run in full. Scope lives in the prompt. |
| "The reviewer output was garbage — dispatch again" | Once, if the campaign's one retry is unused. A second failure closes the campaign `blocked`. |
| "Skip the security pass, the general pass covered it" | Half a review silently downgrades an explicit user choice. Both passes, or blocked. |
| "The finding is probably right, just fix it" | Verify it against current source first. Reviewers emit noise; rubber-stamping cuts both ways. |

## Red flags

- **Never ship a PR without the chosen reviewer.** Unavailability in either pass (auth, rate limit, timeout, empty stdout, schema violation) that the one retry did not cure is blocker #1: no push and no PR. Still run the finish step: it commits the report with `Status: Blocked` and the failure in `Blockers hit`.

## It's working if

- Two external invocations were recorded, or three with one failed call, and none after `campaign_closed: yes`.
- Every finding ended fixed, dismissed with a written reason, or flagged with a why-uncertain note.
- The fix diff passed the required verification scope before Step 7.
- `$REVIEW_ROOT` and every payload temp file are gone.
