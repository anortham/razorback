---
name: executing-plans
description: Executes a written plan in the current agent. Use when running a plan with dependent tasks or without delegation.
---

# Executing Plans

One agent runs the approved plan end to end with no inter-task pauses. Stops come only from the blocker taxonomy and the final PR; decide everything else plan-consistently and log it.

This is the default way to run a plan: the current agent does the work. With Ultracode on (Claude Code), Workflow agents may do the parts; you still own the plan, the review, and the gate (`razorback:using-razorback` `references/workflow-tool.md`). Use `razorback:subagent-driven-development` when the plan has independent tasks, or tasks whose separate context has a clear benefit, and delegation is available and permitted.

**Inputs from `writing-plans`:** plan path, `reviewer_choice` (`none`/`codex`/`claude`), authority ledger (`local_commit_authority`, `push_authority`, `pr_authority`, `merge_authority`, `cleanup_authority`), verification strategy.

**Architecture Quality:** the plan's `architecture-quality` output is authoritative. Preserve the approved architecture; do not redesign locally; report a plan mismatch if code contradicts it.

Announce: "I'm using the executing-plans skill to implement this plan."

## Step 1: Load and Review Plan

1. Read the plan; confirm file paths and symbols still match current code.
2. Real blocker per `razorback:using-razorback` `references/blocker-taxonomy.md` (#3, #4, or #7) → park the affected task and its dependents and continue; stop only when it invalidates the whole plan. Other questions → decide plan-consistently and log (`file:line` + reason).
3. Add each task to the host's task list, if it has one. The plan checkboxes and commits are the record.

## Step 2: Execute Tasks

Per task:
1. Mark it in progress in the task list, if there is one.
2. Read touched code, find callers before changing a symbol, and prove API shapes from current source.
3. Work test-first (`razorback:test-driven-development`). Use its solo acceptance path when delegation is unavailable or excluded. Keep the high-risk fault checks. Meet acceptance criteria and run the assigned verification scope. The plan's slow tier (browser, E2E, real DB) runs once at the branch gate against all tasks, never per task. The Approach is a starting point: if code shows a better way keeping all binding parts (acceptance criteria, Interfaces, Contract inputs, file ownership, Global Constraints, approved architecture) and external behavior, take it and log (`file:line - chose X over Y because Z`); if it alters a binding part, follow the plan and propose the alternative in the report. Fix failing checks and rerun until green; non-converging failures are blocker #5.
4. Review the task's diff: spec compliance, then code quality, including no stub and no weakened check. Fix what you find.
5. Tick this task's acceptance-criteria checkboxes (`[ ]` → `[x]`) that you verified, and no other task's. Stage the plan file in the task's commit, and update the task list, if there is one. Do not pause; continue.
6. Candidate Mode: log non-required refactor candidates in the report or ADR offer, not the diff; fold in only refactors needed for correctness, testability, or avoiding a brittle patch.

Return to Step 1 only if new code evidence contradicts the plan (blocker #3 if it fails).

## Step 3: Pre-merge external review (if chosen)

For `reviewer_choice` `codex` or `claude`: ensure passing ledger entries for current HEAD for the `affected-change` scope over the whole branch diff and the plan's declared `security-secrets` command (`razorback:security-review`; `none declared` skips it). A failure the base already has does not stop the review (its Pre-conditions say how to prove it). Do not run the branch gate here: it runs once, in Step 4, after any review fixes, with the rest of the plan's declared Security scope. Invoke `razorback:pre-merge-review` with plan path, reviewer choice, verification strategy, and ledger. Preserve its immutable `REVIEW CAMPAIGN` setup, counters, and terminal `REVIEW CAMPAIGN STATUS` verbatim. `none` skips this step.

## Step 4: Complete Development

Run this step on every outcome: tasks blocked, review unavailable, push declined, or push not mentioned. It writes the run report; it pushes only with authority.

1. List every worktree and branch this run created.
2. Announce "I'm using the finishing-a-development-branch skill to complete this work." and run `razorback:finishing-a-development-branch` in Autonomous Mode with that list and the verification ledger. It runs the branch gate (Step 1) and reconciles source-control state (Step 2a), Check B of `razorback:using-razorback` `references/source-control-hygiene.md`, then writes the report, pushes and opens the PR when authorized, and stops before merge unless `merge_authority` is authorized. Do not run either check here first: each runs once.

## Blockers

The authoritative taxonomy is the `razorback:using-razorback` skill's `references/blocker-taxonomy.md`. Consult it before stopping.

**Bias rules:**
- When in doubt, press on and flag. A line in the morning report is cheaper than a false wake-up.
- Never silently swallow a judgment call. Every non-obvious decision ends up in the report with file:line + reason.
- A blocker is real only when you cannot reason your way to a plan-consistent path forward.

**Real blockers (stop and report):**
1. Credentials / auth / env broken, with no recovery path in the plan
2. Destructive action not authorized by the plan
3. Plan-contradicting data (codebase reality invalidates a load-bearing assumption)
4. Safety-critical ambiguity (security, data integrity, billing, auth) with no plan answer
5. Unresolvable test failures (repeated fix attempts do not converge)
6. Spending money the plan does not authorize
7. Product decision you cannot infer (materially different results for users, no answer in the request, spec, plan, or code)

A blocker stops that task and its dependents. Finish the other tasks, then run the finish step. When you park a task, settle its edits before the next task or check starts: if they build and pass the other checks, commit only its files and leave the unmet criterion unticked; otherwise save them as a patch outside the tree (`git diff` omits new files: copy those too) and restore only its files. Every later check must run on a clean tree, or it tests code that is not on the branch.

Anything else: pick the plan-consistent option, note the choice in your report, continue. If a reasonable path exists, take it. Full definitions in the taxonomy.

## Checkpoints

Follow `razorback:using-razorback` `references/checkpoint-policy.md` (warranted commits, likely context loss, pre/post Step 3 review; routine commits/phase boundaries need none; non-blocking).

## Recovery

On a resumed run only (post-compaction note, state mismatch, or user says "resume"), follow `razorback:using-razorback` `references/run-recovery.md` before continuing. Name the next action before continuing. Fresh runs skip it.

## Remember

- When the plan is met and checked, stop. New cases from your own probes go in the report, not into this change. Exceptions: a regression that your change caused, and a small local bug on the path.
- Review critically first; meet acceptance criteria within binding parts and verify every task.
- Never start on main/master without explicit user consent.
- Never finish while a worktree this run created holds unnamed uncommitted or unmerged work.

## Integration

`razorback:using-git-worktrees` first (Step 0b + `source-control-hygiene.md` Check A; Check B runs once in finish). `razorback:writing-plans` writes the plan; `razorback:pre-merge-review` at Step 3; `razorback:managing-review-campaigns` owns campaign state; `razorback:finishing-a-development-branch` finishes.
