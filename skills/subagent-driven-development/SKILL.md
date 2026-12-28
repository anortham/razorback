---
name: subagent-driven-development
description: Executes an approved plan with fresh implementer subagents and lead review. Use when a plan has independent tasks and delegation is available.
---

# Subagent-Driven Development

Fresh subagent per delegated task; lead reviews inline (spec + quality). Independent tasks fan out in parallel; dependent tasks run serialized. Commit mode decides who commits.

Read `references/harness-dispatch.md` before first dispatch for harness dispatch/follow-up/wait tools. Explicit Cursor/Composer delegation from another harness uses `razorback:cursor-agent`; this lead still owns review and verification. Use the harness default model unless the user, environment, or lead selects another.

## When to Use

- One coherent task → the current agent does it: directly, or with `razorback:executing-plans` if a plan exists. `razorback:test-driven-development` says when a separate test author helps.
- Ultracode on (Claude Code) → a Workflow script does the dispatch, also for one substantive task; this skill's ownership, review, and gate rules still apply: [`references/workflow-tool.md`](../using-razorback/references/workflow-tool.md).
- Plan without delegation or single-agent selected → `razorback:executing-plans`.
- Plan with independent tasks, or tasks whose separate context has a clear benefit, and delegation is available and permitted → this skill (2+ independent → parallel batch; dependent needing isolation → serialized lane).

## Step 1: Extract Tasks from the Plan

Set `SKILL_DIR=<this skill's absolute directory>` at the start of every shell command that invokes a helper script (shell vars do not persist across calls).

1. Read the plan once and add each task to the host's task list, if it has one; the ledger is the record. If the plan names a Spec, read that too — conflicts resolve against the spec; without a reachable spec, note in the ledger that rulings are provisional.
2. Read the ledger: `ws=$("$SKILL_DIR/scripts/sdd-workspace" PLAN_FILE) && cat "$ws/progress.md"`. Trust it only if line 1 names this plan file; ignore other ledgers or a stray `.razorback/sdd/progress.md`.
3. Tasks complete **with a named commit** in `git log` are DONE. Missing, `pending`, or unverifiable SHAs are **INCOMPLETE** (`parallel-lead-commit` crash window): check `git status`, inspect owned files, then re-review and commit per Commit Mode Contract or re-dispatch.
4. Read the plan's code areas so review catches drift.
5. Validate `## Parallel Execution Contract`: a safe batch with 2+ eligible tasks dispatches together (disjoint file ownership, no unhandled shared resource, no ordering dependency, `Serialization required: No`). Before you call a batch safe, open the script behind each task's assigned command (`package.json`, Makefile, and the files they call) and write in the ledger which database, port, or output it resets, binds, or writes. When two tasks share one, handle it: give each worker its own instance, or have the lead run those commands one at a time and say so in both briefs. The batch is then safe and goes out together. Serialized lanes require `Serialization required: Yes` + `Dependency reason`. Serializing a safe batch requires a recorded dependency or tool limitation — caution is not one.
6. **Pre-dispatch conflict scan:** before Task 1, read `references/preflight.md`, write its conflict table to the ledger, and rule on every conflict.

## Step 2: Dispatch Implementer Subagent

Before dispatch, classify the change with `razorback:test-driven-development`. For a delegated task that changes permissions, billing or data integrity, or that its other conditions cover, follow the [independent acceptance handoff](../test-driven-development/independent-acceptance.md). Send the author only the contract and pre-change evidence, never the implementation brief. Record the red evidence and protected paths in the ledger. Exclude them from implementer and fix ownership. Include both sets of paths in the lead's review and commit. This ordering applies within a task, not across independent tasks.

Template: `./implementer-prompt.md`. Record `BASE=$(git rev-parse HEAD)` first (build review packages/fix diffs from `BASE`, never `HEAD~1`). Save every returned agent ID.

**The brief file is the single source of requirements.** Task text and exact values live only in `task-N-brief.md`, never in the spawn prompt ("read this first — it is your requirements, with the exact values to use verbatim").

Fill every template section: scene-setting, prior interfaces and lead rulings (no prior-task summaries), file ownership, evidence directives, the API-shape evidence requirement, gate invariant, TDD, verification scope, commit mode, architecture-quality context, and report path under `.razorback/sdd/<plan-key>/` (worker returns only status, commits, test summary, concerns).

**Verification scopes** (`references/verification-scopes.md`, read before first dispatch): workers run `worker-red-green`/`worker-ceiling`; lead owns `affected-change`, `branch-gate`, `expensive-specialist`, and verification ledger. The plan's slow tier (browser, E2E, real DB) runs once at the branch gate against all tasks, never per task. Passing ledger entries for the same HEAD + scope are reusable if no tested file changed since the run.

### Commit Mode Contract

Copy one mode into every dispatch and fix prompt:
- `serial-worker-commit`: single-threaded lane; after verification passes, worker stages only owned files and commits (with checkpoint artifact only when warranted).
- `parallel-lead-commit`: safe batch of 2+ or a task split between test author and implementer, even when serialized; worker edits owned files, writes report, runs no `git add`/`git commit`; lead stages and commits after inline review.

Approved scope authorizes local commits. If user/host rules forbid commits, preserve the reviewed diff and report that boundary; never fabricate a SHA.

**Lead tick (`serial-worker-commit`):** after you approve the task, tick its verified acceptance-criteria checkboxes. Commit only the plan file, once, at the end of the serial lane.

**Lead staging (`parallel-lead-commit`):** tick the task's acceptance-criteria checkboxes. When the checkpoint policy calls for a checkpoint, the lead writes it before the commit. Explicitly stage the reviewed task's owned files plus the plan file, and that checkpoint artifact when one exists — `git add <owned paths> <plan file> [<checkpoint>]` — then commit. Never `git add -A`, `git add .`, or `git commit -a` (sibling workers hold unreviewed edits).

**Commit before you record:** commit first, then write the durable-progress line with the real commit SHA.

## File Handoffs

Helpers live in `"$SKILL_DIR/scripts/"` (`sdd-workspace`, `task-brief`, `review-package`). Run by absolute path from the working tree (`-C DIR` for another checkout). `"$SKILL_DIR/scripts/task-brief" PLAN_FILE N` writes `task-N-brief.md` (worker writes `task-N-report.md` beside it); `"$SKILL_DIR/scripts/review-package" PLAN_FILE BASE HEAD` builds the lead's focused diff (no reviewer subagents); in `parallel-lead-commit` nothing is committed yet, so use `PLAN_FILE BASE --worktree <owned paths>`. Details and exit codes: `references/ledger.md`.

## Durable Progress

Workspace: `"$SKILL_DIR/scripts/sdd-workspace" PLAN_FILE` → git-ignored `<repo-root>/.razorback/sdd/<plan-key>/` (ignore stray `.razorback/sdd/progress.md`). Ledger `<workspace>/progress.md` starts with `# Razorback SDD ledger — plan: <plan file path>`. Commit before recording a real commit SHA. Formats and cleanup: `references/ledger.md`.

### Parallel Dispatch (Independent Tasks)

One call per task in a single turn; disjoint file ownership. Coupled tasks run serialized with `Dependency reason`. Review each task inline as it returns; never batch reviews. After a completed batch of file writes, re-read the changed source before the next dispatch.

### Batch Small Same-Shape Work

For several small, independent same-shape edits (repeated one-line fix, constant, or field addition), send ONE dispatch brief to one subagent and review its diff as one unit. Reserve per-task dispatch for work needing its own judgment, tests, or review surface.

## Step 3: Lead Inline Review

One pass by the lead. No reviewer subagents, except read-only Workflow reviewers for the first read with Ultracode on. Checklists: `./spec-reviewer-prompt.md`, `./code-quality-reviewer-prompt.md`.

**Spec:** everything requested, nothing extra (logged better approaches keeping binding parts are valid). Read changed files; reports must prove every symbol, signature, config shape, route, CLI flag, or public contract from source.

**architecture-quality:** the worker preserved the approved architecture or reported a plan mismatch; reject worker-local redesigns of that shape, not a logged better approach inside it.
- Does this keep complexity local?
- Is the caller-facing interface smaller than the behavior it unlocks?
- Are tests written through the same interface callers use?
- Did new seams earn their keep?
- Did this avoid speculative extensibility?
- Did it fix the structural cause, not only the symptom?

**Quality:** compare protected files with the recorded contents after implementation and every fix. Check the actual named tests ran and inspect the fault evidence for each high-risk rule. Require meaningful assertions; no duplication, tight coupling, unclear names, or missing error paths. Read key symbols and search callers of changed APIs. Reviewers will not re-run tests the implementer already ran on the same code — if evidence is missing/illegible, re-read the report or bounce it back. Concrete plans get a quality-focused pass; ambiguous/safety-sensitive tasks get the full pass.

**Severity:** Critical/Important enter Step 4; Minor → `minor (deferred)` ledger line for Step 4a.

**Review cap: 3 iterations**, then an optional reframed 4th attempt (`./fix-prompt.md`, skip if no honest reframe exists), then **Cap adjudication** (Contested / Real but deferred / Real and load-bearing → blocker #5; log every ruling). A real Critical or Important finding left open makes the run `Partial`. Procedure: `references/fix-loop.md`.

**Approved:** first run each check that the worker reported as `not run` because the brief gives it to you. `parallel-lead-commit` → lead stages/commits per contract. A reported sibling failure → rerun that worker's check after the sibling task lands, before you mark the task complete. Either mode → mark the task complete and continue.

**Worker reports BLOCKED:** check the claim in source first. Missing context or a wrong brief → answer it and resume the worker. A repairable failure → Step 4. A real blocker → park that task and its dependents, record it in the ledger, and run the remaining tasks.

**Not complete** (parked, or a real finding left open): settle its uncommitted edits now (see Blockers).

## Step 4: Fixes

Read `references/fix-loop.md` before every fix round (even if read earlier): it holds resume routing, scoped re-review, 4th-attempt/cap adjudication, ledger lines, and the campaign boundary. Iterations 1–3 resume the saved worker; 4th is a reframed fresh dispatch.

## Step 4a: Pre-merge external review (if chosen)

Reviewer `codex` or `claude`: ensure passing ledger entries for current HEAD for the `affected-change` scope over the whole branch diff and the plan's declared `security-secrets` command (`razorback:security-review`; `none declared` skips it). A failure the base already has does not stop the review (its Pre-conditions say how to prove it). Do not run the branch gate here: it runs once, in Step 5, after any review fixes, with the rest of the plan's declared Security scope. Invoke `razorback:pre-merge-review` with plan path, reviewer choice, verification strategy, verification ledger, and deferred ledger lines (`none` skips Step 4a). It owns the bounded campaign: one general pass plus one security pass, fixes, local verification (no post-fix external re-review), and terminal `REVIEW CAMPAIGN STATUS`. Then Step 5.

## Step 5: Complete

Run this step on every outcome: tasks blocked, review unavailable, push declined, or push not mentioned.

1. **Collect rulings:** list every `Ruling:` and `cap ruling` ledger line under "Rulings I made", in order, with cost if wrong. List every `minor (deferred)` line for the report's Next steps; the cleanup deletes the ledger.
2. **Finish:** list every worktree and branch this run or a subagent created, then run `razorback:finishing-a-development-branch` with that list and the verification ledger. It runs the branch gate (Step 1) and reconciles source-control state (Step 2a), Check B of `razorback:using-razorback` `references/source-control-hygiene.md`. Do not run either check here first: each runs once.
3. **Clean up only after the finish skill reports `Complete`** (kept local counts)**:** run `"$SKILL_DIR/scripts/sdd-workspace" --cleanup PLAN_FILE` (handling in `references/ledger.md`; never delete by hand; keep workspace on non-`Complete` outcomes).

## Blockers

The authoritative taxonomy is the `razorback:using-razorback` skill's `references/blocker-taxonomy.md`. Consult it before stopping.

**Bias rules:**
- When in doubt, press on and flag. A line in the morning report is cheaper than a false wake-up.
- Never silently swallow a judgment call. Every non-obvious decision ends up in the report with file:line + reason.

**Real blockers (stop and report):**
1. Credentials / auth / env broken, with no recovery path in the plan
2. Destructive action not authorized by the plan
3. Plan-contradicting data (codebase reality invalidates a load-bearing assumption)
4. Safety-critical ambiguity (security, data integrity, billing, auth) with no plan answer
5. Unresolvable test failures (repeated fix attempts do not converge)
6. Spending money the plan does not authorize
7. Product decision you cannot infer (materially different results for users, no answer in the request, spec, plan, or code)

A blocker stops that task and its dependents. Finish the other tasks, then run the finish step. When you park a task, settle its edits before the next task or check starts: if they build and pass the other checks, commit only its files and leave the unmet criterion unticked; otherwise save them as a patch outside the tree (`git diff` omits new files: copy those too) and restore only its files. Every later check must run on a clean tree, or it tests code that is not on the branch.

Anything else: pick the plan-consistent option, note the choice in your report, continue. Full definitions in the taxonomy.

## Checkpoints

Follow `razorback:using-razorback` `references/checkpoint-policy.md` (warranted commits, likely context loss, pre/post Step 4a review; routine commits/phase boundaries need none; non-blocking).

In `parallel-lead-commit`, workers neither checkpoint nor commit; the lead owns both.

## Recovery

On a resumed run only (post-compaction note, state mismatch, or user says "resume"), follow `razorback:using-razorback` `references/run-recovery.md` including "Delegated runs". After reconciliation, name the next action before continuing. Fresh runs enter at Step 1.

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "This batch looks safe, but serialize to be careful" | Serializing a safe batch requires a recorded dependency or tool limitation. Caution is not one. |
| "`git add -A` just this once — the tree looks clean" | Sibling workers may hold unreviewed in-flight edits. Stage owned files plus the plan file, nothing else. |
| "Record the task complete now, commit in a moment" | A completion record without a verifiable SHA strands work in the crash window. Commit first, then record. |
| "The fix is close — one more round past the cap" | Three attempts, then the reframed 4th, then adjudication. The cap is the mechanism, not a suggestion. |
| "The worker's diff looks fine, skip the re-review" | Every fix gets a scoped re-review. "Attempted" is not ADDRESSED. |
| "The implementer spawned its own reviewer — free extra assurance" | It's a duplicate seat reviewing the same diff; the lead's inline review is the gate. A worker-spawned reviewer is a defect to flag, not rigor. |

## Red Flags

**Never:**
- Start implementation on main/master without explicit user consent
- Ignore subagent questions (answer before they proceed)
- Make a subagent read the plan file or paste exact task text into the spawn prompt (use `task-N-brief.md` for implementation, only the agreed behavior and caller evidence for independent authors)
- Pause for user input between tasks: only the blocker taxonomy stops an approved plan

## Integration

`razorback:using-git-worktrees` first (Step 0b + `source-control-hygiene.md` Check A; Check B runs once in finish). `razorback:writing-plans` writes the plan; `razorback:requesting-code-review` supplies review criteria; `razorback:finishing-a-development-branch` finishes; `razorback:executing-plans` handles single-agent runs.
