---
name: finishing-a-development-branch
description: Integrates a verified branch (push and PR, merge, keep, or discard). Use when implementation and branch checks pass and integration remains open, or for cleanup after a merge.
---

# Finishing a Development Branch

Two flows behind one gate: the branch gate must pass before any push, merge, or menu (one exception: a draft PR for a failure the base already has, Step 1). Autonomous Mode ends at PR creation, unless the user or the publication policy authorized the merge.

**Announce at start:** "I'm using the finishing-a-development-branch skill to complete this work."

**Not here:** `razorback:pre-merge-review` already ran. One quick fix that ends at its commit (`razorback:fixing-small-issues`) never reaches this skill; a quick-fix or Batch mode PR uses Plain finish.

## Mode selection

- Final step of `razorback:executing-plans` or `razorback:subagent-driven-development` → **Autonomous Mode**.
- Invoked directly by the user ("finish this branch") → **Interactive Mode** (read `references/interactive-mode.md`).
- No plan file, and not invoked directly by the user (Bounded, direct, quick-fix, or Batch mode work) → **Plain finish**: run the Step 2 script first and read its notes (the PR base is not always the default branch), then Step 2a, then Step 1 with the project's full test command as the gate and any security scan the project declares (secrets always, dependencies when the work changed them), then push and open one plain-body PR (what changed, gate result, scans run or none declared, anything not done) if authorized; if declined, keep the branch local (only the PR declined: push without one) and do not ask; otherwise ask once, after the gate. The recovery, existing-PR, and missing-base rules in Steps 5 and 6 apply, and Step 6a. Work that is not finished, or an open Critical or Important finding, makes it a draft PR with the gaps first. Uncommitted edits that belong to the user stay out of the commit; if they can change a test result, run the gate on the committed files in a temporary worktree. A gate that fails only on a failure the base already has (all four rules in Step 1) also makes it a draft PR. Any other gate that cannot be repaired → keep the branch local and report it in chat. No checkpoint either: the morning report and its metadata commits belong to plan runs.
- "Merge it", "I merged it", or a notice of a merged PR → **After the merge**.
- Ambiguous plan run → Autonomous.

## Autonomous Mode

No options menu. With recorded authority: commit report, push, open PR with morning-report summary, write full report to `.memories/`, emit terminal pointer, exit.

### Step 0: Resolve publication authority

Read the handoff's authority ledger and preserve cited sources: `local_commit_authority` (authorized by scope unless prohibited), `push_authority`, `pr_authority`, `merge_authority`, `cleanup_authority`. Fill a missing entry from `## Publication policy` in the project or global instructions (`razorback:using-razorback` `references/publication-policy.md`). Implementation approval grants local commits, not push or PR. `declined` is the user's answer, not a gap (an older plan writes it as `missing — declined at approval`): never ask again. Push declined → the branch stays local, whatever the PR entry says. Only the PR declined → push, no PR. Record missing push/PR entries without prompting here; Step 4a owns the single request after Steps 1–4 prepare local materials. If commits are prohibited, stop at the approval/blocker boundary once local diff and review materials are ready.

An approval pause is unfinished work. Prepare the report and save a checkpoint pointer when Goldfish is available. Stage only those files. Commit them together before asking for publication authority.

### Step 1: Verify branch gate

Run Steps 2 and 2a first: commit or land what belongs to this run, so the gate runs once, on the final tree.

Run the plan's `branch-gate` scope (or reuse a passing ledger entry for current HEAD) plus required `expensive-specialist` scopes and the plan's declared Security scope commands (`security-secrets`, `security-deps` — `razorback:security-review`; `none declared` skips them and the report says so).

On failure: keep branch local; diagnose, repair, and rerun the failed scope while a safe, plan-consistent recovery path remains. Capture the failing run to a file once; repair against failing test ids via the runner's filter (`razorback:systematic-debugging` Phase 4); rerun the failed scope once when every id passes, not after each repair. Then rerun any scope that passed earlier if the repair changed code it covers; keep the other results. Follow `razorback:security-review` for security failures. Record attempts and refresh the ledger for the resulting HEAD. Do not classify the first failed run as blocker taxonomy #5.

**A failure the base already has.** The run may still publish, as a draft PR only, when all of these hold:

1. No repair fits the scope: the failure is unrelated to this work, or its files are not yours to change.
2. The same test ids fail with the same error on the base. Run those ids in a temporary worktree at `$BASE_SHA`, then remove that worktree. A missing dependency there is not the same failure. A note from the start of the run is a lead, not proof.
3. Set those ids aside, repair the others, then run the failed scope once in full on the final HEAD. In that run every other test ran and passed. A failure that stops the suite early fails this rule.
4. It is a test, build, or lint failure. A security scope that fails its own policy (`razorback:security-review`) always blocks, even when the base has the finding.

The status is then `Partial`. `Not done` starts with the failing ids, the error, and the base commit that shows it. The PR stays a draft until the gate is green. PR declined → keep the branch local too, because no draft can carry the warning. An open PR that is ready for review → turn it back into a draft before the push (`gh pr ready --undo`); if that fails, do not push, and report `Blocked`.

Otherwise, only after recovery paths are exhausted: classify per blocker taxonomy (#5 unfixable tests, #1 environment). No PR. Write partial report (`Status: Blocked`) to `.memories/autonomous-run-YYYY-MM-DD-<slug>.md`. When Goldfish is available, save a checkpoint before committing using the Step 4 checkpoint contents (`references/checkpoint-and-recovery.md`), including the blocker and `next` recovery action, and stage it with the report. Emit `Blocked. Report: <path>`, exit.

### Step 2: Determine base branch and merge-base commit

Set SKILL_DIR to this skill directory and PLAN_BASE to the plan's `**Base branch:**`. When the plan names none, leave PLAN_BASE empty; do not guess `main`. When the script then prints a `note:` that HEAD contains an unmerged branch or holds commits of one, check `git log`: if this work was cut from that branch, set PLAN_BASE to it, rerun, and log the choice. A default branch named in the environment info is not the user's choice of base. Newer commits on the parent branch are no reason against it: a PR does not revert them. A worker branch this run merged is not a base. A `note:` about unpushed commits on the base goes in the report. HEAD is the base branch itself → move the run's commits to a new branch before any push; never push the default branch. Resolve `$BASE_BRANCH` (`gh pr create --base`) and `$BASE_SHA`:

```bash
BASE_RESULT=$(node "$SKILL_DIR/../using-razorback/scripts/review-base.mjs" . "${PLAN_BASE:-}") || exit 1
eval "$BASE_RESULT"
```

Compare the result with any pre-merge handoff. If the branch or merge base changed, stop before publication and report the stale review. Do not assume `main` when repos target `develop` or `release/*`. Unresolvable → blocker #3 (`Status: Blocked` per Step 1, do not push).

### Step 2a: Reconcile source-control state

Run Check B of `razorback:using-razorback` `references/source-control-hygiene.md`:

```bash
git status --short --branch
git worktree list
git -C <path> status --short --branch        # per listed worktree
git log --oneline "$BASE_SHA".."<branch>"
```

| Class | Meaning | Action |
|-------|---------|--------|
| Landed | Ancestors of this branch or merged into base | None |
| Riding along | On the branch about to be pushed | None |
| Stranded | Absent from base/this branch, or uncommitted changes in a worktree this run created | Land or name it; if the gate already ran, then after the last landing, rerun Step 1 once |
| The user's | Outside razorback-managed locations, or branch not created by this run | Report path; change nothing |

Deliberately left stranded work goes in `Next steps` (`Status: Complete`). Unexplained stranded work is a logged judgment call. A worktree stays until its PR merges (After the merge).

### Step 3: Render morning report

Fill `./morning-report-template.md` from run fields (plan, branch, tasks, duration, publication authority + sources, judgment calls, external review, tests, blockers, `git diff --stat $BASE_SHA..HEAD`, Step 2a state, next steps).

**Status comes from evidence, not from PR creation.** Read the plan's checkboxes, the ledger's `not complete`, `deferred`, and `cap ruling` lines, the campaign status, and the scopes that ran. Take the first row that matches:

| State | Status |
|---|---|
| The branch gate or one of its scopes (security, specialist) fails or cannot run (except a failure the base already has, Step 1), a chosen reviewer gave no usable review, or a blocker left nothing to ship | `Blocked` |
| The branch gate fails only on a failure the base already has (all four rules in Step 1) | `Partial` |
| A task or acceptance criterion is not met, a real Critical or Important finding is open (external review: critical or high, in the plan's scope, flagged ones included; an open medium one goes in `Next steps`), or a required check outside the gate did not run | `Partial` |
| Push authority is `missing`, or push is authorized and PR authority is `missing` | `Awaiting publication approval` |
| Everything is met | `Complete` (add `- kept local` when push was declined) |

Read the code behind a criterion before you count it as met. List every gap in the report's `Not done` section: the first thing the user reads after the status. A `Partial` run with authority still pushes, and opens the PR as a draft whose body starts with that list. A small gap you can still close is not `Partial` yet: close it, then rerun Step 1.

Commit `Status: Awaiting publication approval` before Step 4a asks, so the request uses a finished report. A `Partial` run with missing authority stays `Partial`: Step 4a asks the same one question.

- **Full report** — every section, for `.memories/`.
- **PR summary** — status, Not done, What shipped, External review, Blockers, Next steps; link committed `.memories/` file instead of inlining judgment calls.
- **Report digest (opt-in)** — `.html` sibling per `razorback:using-razorback` `references/digest-kit.md`, written only when requested in this session or project instructions.

### Step 4: Write full report + commit

Write `.memories/autonomous-run-YYYY-MM-DD-<slug>.md` (plus `.html` sibling if requested). Render `{{pr_url}}` as `opened after this report: gh pr view <branch>`, as `declined` when push or PR was declined, or as `not created (blocked)`; with no PR, drop the `Review PR` line. The report is committed before PR creation, and no later commit writes the URL back.

The report is the run's handoff record. If stopping with unfinished work (`Blocked`, `Partial`, or `Awaiting publication approval`), read `references/checkpoint-and-recovery.md` for exact Step 4 checkpoint contents and save one `goldfish:checkpoint` before this commit when Goldfish is available (stage its `Saved:` artifact in the same commit; never a checkpoint-only follow-up commit). A run that ends `Complete` saves no checkpoint here. If Goldfish is unavailable, the report and git state remain sufficient for recovery.

```bash
git add .memories/autonomous-run-YYYY-MM-DD-<slug>.md   # plus .html sibling if requested, and warranted checkpoint
git commit -m "docs: autonomous run report for <plan name>"
```

Metadata-only commit (`.memories/` only), so Step 1 test evidence carries over. The secrets scan does not: Step 5 repeats it before the push. A commit that only ticks checkboxes in the plan file keeps it too: tick a criterion that only the gate can prove here, after the gate proved it, and check with `git diff` that no other text changed. Any other edit outside `.memories/` invalidates evidence and requires rerunning the branch gate before push. Later report mutations update any digest sibling in the same commit.

### Step 4a: Request missing publication authority once

- **Status `Blocked`** → skip Steps 5 and 6, whatever the authority. Do not ask. Go to Step 7 with the blocker.
- **Authority recorded** → skip this step; go to Step 5.
- **Push declined at approval** → skip Steps 5 and 6. Keep the branch local with the status from Step 3, and go to Step 7. Do not ask, and do not offer to push.
- **Missing** → ask once, as below. `razorback:writing-plans` and `razorback:brainstorming` ask at approval, so this stop is the fallback.

On resume, verify live authority and name the next action first. Check that the report and any checkpoint are committed. Ask using the prepared report once for all missing push/PR authority. Emit local terminal pointer and stop.

Read `references/checkpoint-and-recovery.md` when resuming: recall/live-state checks, authority metadata updates, conditional checkpoint update, and source-control state check before push.

### Step 5: Push branch

Before every push, run the plan's declared `security-secrets` command again if a commit was added since its last pass, including a report or checkpoint commit. `none declared` skips it. A finding blocks the push (`razorback:security-review`).

```bash
git push -u origin <branch>
```

Capture exact output and exit status. On failure, read `references/checkpoint-and-recovery.md` and walk its recovery ladder: inspect the exact failure and remote branch state (already-landed check, bounded transient retries, no unchanged auth retry, non-fast-forward reconciliation with re-verification, never force push). Emit `Status: Blocked` with report + checkpoint only after recovery paths are exhausted.

### Step 6: Create PR

When the PR was declined, skip this step. A `Partial` run adds `--draft` (or the forge's equivalent). The branch already has an open PR (`gh pr view <branch>`) → the push updated it: edit its body with the new summary, mark a draft ready when the status is now `Complete` (`gh pr ready`), keep the Step 3 status, and skip the ladder. The base is missing from the remote (`git ls-remote --heads origin "$BASE_BRANCH"` is empty) → push that branch first if the plan or the user authorized it, then go on; without authority do not push it, do not open a PR against another base, use rung 4, and name it. Otherwise walk the forge ladder, stopping at the first rung that succeeds:

1. `gh pr create --base "$BASE_BRANCH" --title "<plan or feature name>" --body "$(rendered_pr_summary)"` — capture URL.
2. Another forge CLI (`glab mr create`, `tea pr create`) with equivalent args — capture URL.
3. Creation URL printed on push — record `PR: not created — open <creation-url>`; `next` = open URL.
4. No rung worked — record in `Blockers hit`; `next` = retry PR creation after resolving failure.

Rungs 1–2 keep the status from Step 3 with no further commit. Rungs 3–4 end `Status: Partial`: when Goldfish is available, save a checkpoint using the Step 4 checkpoint contents (`references/checkpoint-and-recovery.md`) with that `next` unless already captured. Stage the report, checkpoint, and digest when present together, commit, push, emit pointer (with creation URL on rung 3), exit.

### Step 6a: Merge when authorized

Only with `merge_authority: authorized`, and only a `Complete` run whose PR is not a draft. Wait for the PR checks. All green → `gh pr merge <number> --match-head-commit <verified HEAD>` with the project's usual method, then After the merge. A failed check → diagnose and repair it as in Step 1, or leave the PR open and report it. Otherwise skip this step and do not ask.

### Step 7: Emit terminal pointer

```
Done. PR: <url>. Report: .memories/autonomous-run-YYYY-MM-DD-<slug>.md.
```

For another status, put it in place of `Done` and name what is not done: `Partial. Draft PR: <url>. Not done: <items>. Report: <path>`. Kept local: `Done. Branch <name> kept local, as you chose. Report: <path>`.

Append ` Digest: .memories/autonomous-run-YYYY-MM-DD-<slug>.html` when requested.

### Autonomous Mode rules

- **Never merge the PR or target branch, unless `merge_authority` is authorized (Step 6a)** (integrating remote changes into the feature branch under Step 5 is not merging the PR).
- **Never show an options menu or fall back to Interactive Mode mid-run.** Step 4a is the only routine prompt after local work and review materials are ready; on failure, emit `Status: Blocked` or `Status: Partial` and exit.
- **Never merge, push, or offer options with a failing/unverified branch gate; the one exception is the draft PR for a failure the base already has (Step 1). Never force-push without explicit request.**
- **Always write the report to `.memories/`** on every outcome.
- **Never report `Complete` with an unmet criterion, an open Critical or Important finding, or a required check that did not run.**
- **Never report `Complete` with unaccounted source-control state.** Run Check B (`source-control-hygiene.md`); Step 2a lands or names stranded work.
- **Never remove a worktree in Autonomous Mode before its PR merges**, except the temporary one this skill made for a check.

## After the merge

Read `references/after-merge.md`. In short: merge if the user asked for it, then run `scripts/after-merge.mjs` from the main worktree: first the dry run, then `--apply` when the user said "merge it" or "I merged it", or `cleanup_authority` is authorized. It switches a clean main worktree on a merged branch back to the base, removes only clean worktrees and branches with proof of the merge, fast-forwards the local base, and prints one proof line per item.

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "Tests passed earlier, the gate is a formality" | The gate needs evidence for the current HEAD. Stale evidence is no evidence. |
| "Fixed one failure, rerun the whole gate to see the rest" | The captured first run lists every failure. Fix them against their ids; rerun the gate once. |
| "The gate is green and the finding was deferred, so the run is complete" | Deferred is not fixed. The gate did not test it. `Partial`, listed first. |
| "The PR is open, the run may as well merge it" | A merge needs `merge_authority`. Without it, stop at the PR. |
| "The push failed — I'll just show the menu" | Mid-run fallback breaks the autonomous contract. Report `Blocked` and exit. |
| "The other worktree isn't this run's problem" | Unaccounted state makes the report a lie. Land it or name it. |
| "Removing the worktree now saves the user a step" | The branch is live behind an open PR. Disposition is the user's call. |
| "Removal refused — `--force` is just finishing the cleanup" | The refusal means files exist only in that worktree. `--force` destroys them permanently. Show the user and ask. |

## Integration

- **Called by:** `razorback:executing-plans`, `razorback:subagent-driven-development` (Autonomous); direct user invocation (Interactive).
- **Pairs with:** `razorback:using-git-worktrees` (Interactive Options 1 & 4); `morning-report-template.md` (Step 3).
