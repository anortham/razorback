---
name: fixing-small-issues
description: Fixes small, local defects on the current checkout, or a list of them on one branch. Use for minor tweaks (off-by-one, label, CSS, copy, config), before debugging, brainstorming, or a worktree.
---

# Fixing Small Issues

Triage-first path for small, local, reversible changes: locate, measure against objective criteria, fix in place, verify affected scope. No worktree, baseline suite, design doc, or worker dispatch. Lists of such items run as one batch (Batch mode): one branch, one gate, one PR.

**Announce at start:** "I'm using the fixing-small-issues skill to triage this."

## The Iron Law

```
NO INFRASTRUCTURE BEFORE INVESTIGATION
```

No worktree, setup, or baseline/full-suite run until the target is located and the tier is chosen.

**Not for:** new features/components; changed public contracts, permissions, billing, data integrity, schemas, dependencies, or security behavior (`razorback:test-driven-development` defines the high-risk rules and their fault check); anything exceeding the criteria. When unsure, run Step 1.

## Step 1: Investigate (no infrastructure)

- Locate target via search + file read; check callers if possibly shared.
- Defects: reproduce and name root cause with evidence before fixing (`razorback:systematic-debugging` only if still unclear).
- Tweaks: confirm exact selector, constant, or string in current source.

## Step 2: Triage (measure, don't vibe)

Quick-fix applies only when ALL criteria hold (project instructions may tune numbers):

| Criterion | Threshold |
|-----------|-----------|
| Target located | Confirmed with evidence from current source, not guessed |
| Files | ≤ 2 source files (tests excluded) |
| Lines | ~20 changed lines (tests excluded) |
| Contracts | No public API, schema, persisted-data, config-contract, security-behavior, permission, billing, data-integrity, or dependency changes |
| Structure | No new modules or components (new test file is fine) |
| Reversibility | A single `git revert` cleanly undoes it |

**Mechanical changes.** If only the file or line limits fail, check every use first. Continue directly for one reversible transformation with unchanged behavior and no design choice. Verify all affected callers and review the complete diff. A private rename across three files qualifies. A rename used in stored keys or a one-line permission change fails the contract check.

**Any other failure or unknown → exit.** Name it and route to `razorback:brainstorming` triage. An unknown is a failure, not a pass.

**All pass or mechanical exception verified →** announce: "Quick-fix tier: <summary> (N files, ~M lines)." No user consent is needed to proceed — pre-authorized policy; `using-git-worktrees` is never invoked.

## Step 3: Fix in place

- Edit on current checkout (protected branch → plain feature branch, never a worktree). Run `git status` first; commit only your own files and hunks, never the user's uncommitted edits.
- TDD applies when suitable automation can test the behavior: write a failing regression test first, watch it fail for the expected reason, then make the minimal fix (`razorback:test-driven-development` only if test shape is unclear). A missing test is not an exception. Only when there is no suitable automated test surface (unsuitable, not merely absent from the current test suite) may you use a manual check — record why automation is unsuitable and an observable before-and-after result. Stricter project instructions can prohibit this exception, and it does not waive tests for other behavior in the change.
- Extend the cheapest existing check for the changed outcome. Keep accepted cases and fixtures intact. Add a case only for a distinct risk.
- One fix at a time; no unrequested refactors or improvements. A real bug you see in the code you read for this fix is different: fix it in its own commit when it passes Step 2, otherwise name it in the summary with `file:line`.
- If the fix cuts a real corner with a known ceiling, mark it `# razorback: <ceiling>, <upgrade trigger>` (`//` in C-family). `razorback:harvesting-debt` collects markers later.

## Step 4: Verify the affected scope only

- Find affected callers/tests natively; confirm symptom is gone. A failing test iterates on its own id until it passes; the impacted set runs once after. Claim fixed only with fresh output (`razorback:verification-before-completion`).
- The full suite never runs per fix. It runs once, at the branch gate.
- Commit clearly. One fix ends at the commit, on the user's working branch or on the branch you cut for it: no gate and no PR question, unless the user asked for a PR.
- **Before any push or PR, load `razorback:finishing-a-development-branch` and follow its Plain finish.** The PR belongs to the branch, not to the item, so finish the queued items first (Batch mode). Plain finish finds the PR base, runs the branch gate and any declared secrets scan once, and opens one plain-body PR (done, left out + why, gate result) if authorized; if declined, keep the branch local and do not ask; otherwise ask once, after the gate.
- List any `# razorback:` markers left (`<file>:<line>` + ceiling) or say "no markers left."

## Batch mode: a list of small items

A list of small, independent items is one batch — not N PRs and not a plan. Announce: "Batch mode: <N> items on branch <name>."

- One branch for the whole batch (protected → one plain feature branch).
- Triage each item per Step 2 as reached; fix, verify affected scope, commit, move on (track with harness task list).
- Measure criteria/triggers per item, never against the sum of the branch.
- Apply the mechanical exception per item. Failed/triggered items leave the batch: note them, finish the rest, then route leftovers to `razorback:brainstorming` triage. One hard item never promotes the whole list to a plan.
- Full/slow suites run once after the last item as the branch gate, then one PR (Step 4, Plain finish). Never a gate or a PR per item.
- No plan file, worker, ledger, task report, or morning report (`razorback:writing-plans` is for handoff/multi-session/coordination, never item count).
- Disjoint items may use `razorback:dispatching-parallel-agents`; lead reviews each diff, then one gate and one PR.

## Escalation triggers

Checked continuously while fixing:
- Exceeds a size limit (**3rd source file** or extra lines) without meeting the mechanical exception in Step 2
- Root cause in **shared or public code** (API, schema, shared state, security boundary, billing) — check callers
- A **second fix attempt fails**
- Needs a **dependency change or new module**

On any trigger: STOP, move unfinished edits to a new branch or leave them uncommitted (never commit unverified work to the user's branch), promote to `razorback:brainstorming` or `razorback:writing-plans` with evidence. Escalation is a tier change, not a failure.

## Rationalization Table — Both Directions

Downscaling abuse and ceremony reflex are both violations.

| Excuse | Reality |
|--------|---------|
| "It's basically small" (no measurement) | Measure files and lines against the criteria. Unknown = not quick-fix. |
| "Skip the regression test, it's tiny" | Tiny fixes regress too. Test surface exists → failing test first. |
| "One more file won't hurt" | Recheck Step 2. Only a verified mechanical change can exceed the size limits. |
| "Better safe than sorry — run the full suite first" | Suite-before-looking is the incident this skill was built from. Affected scope only. |
| "The rules say always use a worktree" | Not on this tier. Worktrees are for plan execution and feature work. |
| "I should ask the user to opt out of the ceremony" | The tier is pre-authorized policy. Asking re-imports the interruption the tier removes. |
| "Brainstorming says modifying behavior MUST brainstorm" | Repairing or tuning agreed behavior is not designing new behavior. Brainstorming governs design work. |
| "I'm almost done, no need to escalate" | Triggers are objective. Almost-done past a trigger is how 20-line fixes become 200-line messes. |
| "A narrow workaround keeps it in budget" | The tier is measured by where the root cause lives, not by how small you can make the diff. A symptom patch that dodges a shared-code root cause is an escalation, not a fix. |
| "Eleven items, so eleven PRs" | The PR belongs to the branch. One branch, one gate, one PR. A gate per item is the all-day run Batch mode exists to prevent. |
| "Eleven items is too big for this tier, so write a plan" | The criteria measure one item. A list of small items is a batch, not a plan. |

## Red Flags — STOP

- Running any test suite before opening the implicated code
- Dispatching an implementer subagent for a ≤ 20-line fix
- Opening a PR, or running the full suite, after each item of a batch

## It's working if

- Tier announced with measurements first; affected scope ran and full suite stayed out of the inner loop.
- Corners carry `# razorback:` markers and closing summary reports them; triggers fired immediately; batches shipped on one branch with one gate and one PR.

## Integration

**Entered from:** user, `razorback:brainstorming` triage, or `razorback:systematic-debugging` Phase 4. **Exits to:** standard flow on trigger/failed criterion. **Never calls:** razorback:using-git-worktrees. Project instructions supply threshold tuning and affected-scope commands.
