---
name: finishing-a-development-branch
description: Integrates a verified branch via push/PR with a morning report, or merge, keep, or discard. Use when implementation, branch checks, and any chosen razorback:pre-merge-review pass and branch integration remains open.
---

# Finishing a Development Branch

Two flows behind one gate: the branch gate must pass before any push, merge, or menu. Autonomous Mode ends at PR creation; merge is never automatic.

**Announce at start:** "I'm using the finishing-a-development-branch skill to complete this work."

**Not here:** `razorback:pre-merge-review` already ran. Quick-fix work and Batch mode (`razorback:fixing-small-issues`) open their own PR with a plain body and never reach this skill; the morning report and its metadata commits belong to plan runs.

## Mode selection

- Final step of `razorback:executing-plans` or `razorback:subagent-driven-development` → **Autonomous Mode**.
- Invoked directly by the user ("finish this branch") → **Interactive Mode** (read `references/interactive-mode.md`).
- Ambiguous → Autonomous.

## Autonomous Mode

No options menu. With recorded authority: commit report, push, open PR with morning-report summary, write full report to `.memories/`, emit terminal pointer, exit.

### Step 0: Resolve publication authority

Read the handoff's authority ledger and preserve cited sources: `local_commit_authority` (authorized by scope unless prohibited), `push_authority`, `pr_authority`. Implementation approval grants local commits, not push or PR. Record missing push/PR entries without prompting here; Step 4a owns the single request after Steps 1–4 prepare local materials. If commits are prohibited, stop at the approval/blocker boundary once local diff and review materials are ready.

An approval pause is unfinished work. Before asking for publication authority, prepare the run report, save a checkpoint pointer when Goldfish is available, and commit them together.

### Step 1: Verify branch gate

Run the plan's `branch-gate` scope (or reuse a passing ledger entry for current HEAD) plus required `expensive-specialist` scopes and the plan's declared Security scope commands (`security-secrets`, `security-deps` — `razorback:security-review`; `none declared` skips them and the report says so).

On failure: keep branch local; diagnose, repair, and rerun the failed scope while a safe, plan-consistent recovery path remains. Capture the failing run to a file once; repair against failing test ids via the runner's filter (`razorback:systematic-debugging` Phase 4); rerun the failed scope once when every id passes, not after each repair. Follow `razorback:security-review` for security failures. Record attempts and refresh the ledger for the resulting HEAD. Do not classify the first failed run as blocker taxonomy #5.

Only after recovery paths are exhausted: classify per blocker taxonomy (#5 unfixable tests, #1 environment). No PR. Write partial report (`Status: Blocked`) to `.memories/autonomous-run-YYYY-MM-DD-<slug>.md`. When Goldfish is available, save a checkpoint before committing using the Step 4 checkpoint contents (`references/checkpoint-and-recovery.md`), including the blocker and `next` recovery action, and stage it with the report. Emit `Blocked. Report: <path>`, exit.

### Step 2: Determine base branch and merge-base commit

Resolve `$BASE_BRANCH` (`gh pr create --base`) and `$BASE_SHA`:

```bash
if [ -n "$PLAN_BASE" ]; then BASE_BRANCH="$PLAN_BASE"
elif DEFAULT_REF=$(git symbolic-ref --quiet refs/remotes/origin/HEAD 2>/dev/null); then BASE_BRANCH="${DEFAULT_REF#refs/remotes/origin/}"
elif git show-ref --verify --quiet refs/heads/main; then BASE_BRANCH=main
elif git show-ref --verify --quiet refs/heads/master; then BASE_BRANCH=master
fi
BASE_SHA=$(git merge-base HEAD "$BASE_BRANCH")
```

Do not assume `main` when repos target `develop` or `release/*`. Unresolvable → blocker #3 (`Status: Blocked` per Step 1, do not push).

### Step 2a: Reconcile source-control state

Run Check B of `razorback:using-razorback` `references/source-control-hygiene.md`:

```bash
git status --short --branch
git worktree list
git -C <path> status --short --branch        # per listed worktree
git log --oneline "$BASE_BRANCH".."<branch>"
```

| Class | Meaning | Action |
|-------|---------|--------|
| Landed | Ancestors of this branch or merged into base | None |
| Riding along | On the branch about to be pushed | None |
| Stranded | Absent from base/this branch, or uncommitted changes in a worktree this run created | Land or name it; after the last landing, rerun Step 1 once |
| The user's | Outside razorback-managed locations, or branch not created by this run | Report path; change nothing |

Deliberately left stranded work goes in `Next steps` (`Status: Complete`). Unexplained stranded work is a logged judgment call. Autonomous Mode never removes worktrees.

### Step 3: Render morning report

Fill `./morning-report-template.md` from run fields (plan, branch, tasks, duration, publication authority + sources, judgment calls, external review, tests, blockers, `git diff --stat $BASE_SHA..HEAD`, Step 2a state, next steps).

Render `Status: Awaiting publication approval` when `push_authority` or `pr_authority` is missing so Step 4a asks using the prepared report without dirtying committed metadata.

- **Full report** — every section, for `.memories/`.
- **PR summary** — status, What shipped, External review, Blockers, Next steps; link committed `.memories/` file instead of inlining judgment calls.
- **Report digest (opt-in)** — `.html` sibling per `razorback:using-razorback` `references/digest-kit.md`, written only when requested in this session or project instructions.

### Step 4: Write full report + commit

Write `.memories/autonomous-run-YYYY-MM-DD-<slug>.md` (plus `.html` sibling if requested). Render `{{pr_url}}` as `opened after this report: gh pr view <branch>`. The report is committed before PR creation, and no later commit writes the URL back.

The report is the run's handoff record. If stopping with unfinished work (`Blocked`, `Partial`, or `Awaiting publication approval`), read `references/checkpoint-and-recovery.md` for exact Step 4 checkpoint contents and save one `goldfish:checkpoint` before this commit when Goldfish is available (stage its `Saved:` artifact in the same commit; never a checkpoint-only follow-up commit). A run that ends `Complete` saves no checkpoint here. If Goldfish is unavailable, the report and git state remain sufficient for recovery.

```bash
git add .memories/autonomous-run-YYYY-MM-DD-<slug>.md   # plus .html sibling if requested, and warranted checkpoint
git commit -m "docs: autonomous run report for <plan name>"
```

Metadata-only commit (`.memories/` only), so Step 1 evidence carries over. Any edit outside `.memories/` invalidates evidence and requires rerunning the branch gate before push. Later report mutations update any digest sibling in the same commit.

### Step 4a: Request missing publication authority once

Skip if Step 0 found push/PR authority recorded, or if `declined at approval` (keep branch local, report `Status: Awaiting publication approval`, exit). `razorback:writing-plans` and `razorback:brainstorming` ask at approval, so this stop is the fallback.

After Steps 1–4 finish local materials, report, and checkpoint (when Goldfish is available), ask using the prepared report once for all missing push/PR actions (approval boundary, not blocker). Emit local terminal pointer and stop.

Read `references/checkpoint-and-recovery.md` when resuming: recall/live-state checks, authority metadata updates, conditional checkpoint update, and source-control state check before push.

### Step 5: Push branch

```bash
git push -u origin <branch>
```

Capture exact output and exit status. On failure, read `references/checkpoint-and-recovery.md` and walk its recovery ladder: inspect the exact failure and remote branch state (already-landed check, bounded transient retries, no unchanged auth retry, non-fast-forward reconciliation with re-verification, never force push). Emit `Status: Blocked` with report + checkpoint only after recovery paths are exhausted.

### Step 6: Create PR

Walk the forge ladder, stopping at the first rung that succeeds:

1. `gh pr create --base "$BASE_BRANCH" --title "<plan or feature name>" --body "$(rendered_pr_summary)"` — capture URL.
2. Another forge CLI (`glab mr create`, `tea pr create`) with equivalent args — capture URL.
3. Creation URL printed on push — record `PR: not created — open <creation-url>`; `next` = open URL.
4. No rung worked — record in `Blockers hit`; `next` = retry PR creation after resolving failure.

Rungs 1–2 end `Complete` with no further commit. Rungs 3–4 end `Status: Partial`: when Goldfish is available, save a checkpoint using the Step 4 checkpoint contents (`references/checkpoint-and-recovery.md`) with that `next` unless already captured. Stage the report, checkpoint, and digest when present together, commit, push, emit pointer (with creation URL on rung 3), exit.

### Step 7: Emit terminal pointer

```
Done. PR: <url>. Report: .memories/autonomous-run-YYYY-MM-DD-<slug>.md.
```

Append ` Digest: .memories/autonomous-run-YYYY-MM-DD-<slug>.html` when requested.

### Autonomous Mode rules

- **Never merge the PR or target branch** (integrating remote changes into the feature branch under Step 5 is not merging the PR).
- **Never show an options menu or fall back to Interactive Mode mid-run.** Step 4a is the only routine prompt after local work and review materials are ready; on failure, emit `Status: Blocked` or `Status: Partial` and exit.
- **Never merge, push, or offer options with a failing/unverified branch gate; never force-push without explicit request.**
- **Always write the report to `.memories/`** on every outcome.
- **Never report `Complete` with unaccounted source-control state.** Run Check B (`source-control-hygiene.md`); Step 2a lands or names stranded work.
- **Never remove a worktree in Autonomous Mode.** Disposition behind an open PR is the user's call.

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "Tests passed earlier, the gate is a formality" | The gate needs evidence for the current HEAD. Stale evidence is no evidence. |
| "Fixed one failure, rerun the whole gate to see the rest" | The captured first run lists every failure. Fix them against their ids; rerun the gate once. |
| "The PR is open, the run may as well merge it" | Stopping at PR creation is the design. Merge is a separate human (or agent) action after review. |
| "The push failed — I'll just show the menu" | Mid-run fallback breaks the autonomous contract. Report `Blocked` and exit. |
| "The other worktree isn't this run's problem" | Unaccounted state makes the report a lie. Land it or name it. |
| "Removing the worktree now saves the user a step" | The branch is live behind an open PR. Disposition is the user's call. |
| "Removal refused — `--force` is just finishing the cleanup" | The refusal means files exist only in that worktree. `--force` destroys them permanently. Show the user and ask. |

## Integration

- **Called by:** `razorback:executing-plans`, `razorback:subagent-driven-development` (Autonomous); direct user invocation (Interactive).
- **Pairs with:** `razorback:using-git-worktrees` (Interactive Options 1 & 4); `morning-report-template.md` (Step 3).
