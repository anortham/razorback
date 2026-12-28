---
name: writing-plans
description: Writes an implementation plan file. Use when work needs a handoff, spans sessions, or coordinates parallel agents, before coding.
---

# Writing Plans

**Announce:** "I'm using the writing-plans skill to create the implementation plan."

Run in the task worktree from `razorback:brainstorming` (otherwise run `razorback:using-git-worktrees` first). Save to `docs/plans/YYYY-MM-DD-<feature-name>.md`. Copy templates from `task-templates.md` (this directory).

**Not for:** one coherent task the current agent can finish directly, or a small local defect (`razorback:fixing-small-issues`).

## When to Write a Plan File

Write a plan file only when it crosses a boundary:
- **Handoff:** another session, agent, or person executes it.
- **Multi-session:** work spans sessions and needs persisted decisions.
- **Coordination:** parallel workers need file ownership, ordering, and shared contracts.

Otherwise use a harness task list and work directly. An item count is never the reason: small independent items are a batch (`razorback:fixing-small-issues` Batch mode: one branch, one gate, one PR, no plan file).

After approval, razorback runs to completion and stops only for real blockers (`razorback:using-razorback` `references/blocker-taxonomy.md`).

## What a Plan Binds

A plan binds outcomes and contracts, not steps. Executors read current source and find the path.

- **Binding:** Goal and each task's acceptance criteria, Interfaces, Contract inputs, file ownership, Global Constraints, and approved architecture.
- **Not binding:** Approach (starting point; executors may take a better path keeping binding parts and external behavior unchanged, logging the choice).

Put every invariant in a binding field, not only Approach. Do not prewrite the implementation: include code only for exact contracts, schemas, migrations, or strings. Executors work test-first (`razorback:test-driven-development`). When a task uses a separate test author, assign protected paths to the test author first, exclude them from implementation and use `parallel-lead-commit` for the combined change. Name the focused fault check for each changed permission, billing or data-integrity rule.

## Before Writing

1. **Scope check:** split independent subsystems into one plan each, producing working software alone.
2. **Read touched code** and search callers/tests of changed symbols. Never guess file paths, line numbers, symbol names, function signatures, config shapes, route names, CLI flags, or public contracts.
3. **External API staleness:** apply `razorback:grounding-in-current-docs` where knowledge may be stale and record verified surfaces/URLs.
4. **File structure:** map created/modified files (one responsibility each); follow existing patterns; split unwieldy files only when already modified.

## Task Slicing

- **Vertical slices by default:** one thin observable behavior end to end per task (riskiest first); horizontal layers only when shared across slices or locking a contract before fan-out.
- **Keep it compilable:** each task ends building with worker verification green, then Apply commit mode (`serial-worker-commit` or `parallel-lead-commit`).
- **Rollback-friendly order:** partial execution stays shippable or cleanly revertible. Slices are not stop points.
- **No placeholders:** "TBD", "implement later", "add appropriate error handling", unspecific test asks, or "similar to Task N" are plan failures.

## Global Constraints

Required before the task list: requirements binding every task (version floors, dependency limits, naming/copy rules, platform support, exact strings/formats). Copy verbatim from spec; tasks do not repeat them, because each worker brief ends with this section.

## Architecture Quality

Non-mechanical plans record the approved module/interface shape and main architecture risk in the header's `Architecture Quality` field; mechanical plans write `No Architecture Impact`. If code reality contradicts the approved shape, workers report a plan mismatch instead of redesigning locally.

## Base Branch

Every plan header names its `**Base branch:**`: the branch the work was cut from and merges into. Stacked work names the unmerged branch below it. The review diff and the PR target come from this line. If that branch is not on the remote, say in the approval question that the PR needs it pushed too, and record a yes in the header: `push_authority: authorized, base branch included`.

## Spec Pointer

**Spec:** Every plan header points to its spec/design doc (`**Spec:** [path]`). Conflicts resolve against the spec; without a reachable spec, note in the ledger that rulings are provisional.

## Verification Strategy

Required. Razorback owns scope boundaries; the target repo owns commands (never bake runner commands into skills). If undocumented, define **worker**, **affected-change**, **branch**, **expensive**. `Expensive tier` names slow suites (browser, E2E, real DB, multi-minute) — each runs once at the branch gate against the whole batch, never per task or inside worker/affected-change scopes.

Never leave security blank:

```markdown
**Security scope:** [Project-defined secrets-scan and dependency-audit commands run at the branch gate, or `none declared`.]
```

`razorback:finishing-a-development-branch` renders `none declared` in the morning report; `razorback:security-review` defines `security-secrets` and `security-deps`.

## Parallel Execution Contract

Required before the task list (table in `task-templates.md`): per-task `Parallel batch` (shared label only when conflict-free), exact `File ownership`, `Serialization required` (`Yes` only for real dependency/tool limit), and mandatory `Dependency reason` (blocking reason, `None - safe parallel batch.`, or `Not applicable - single task.`).

Commit mode: `serial-worker-commit` (worker verifies, stages owned files, commits, records SHA) or `parallel-lead-commit` (worker hands diff to lead for staging/commit after inline review).

## Task Structure

Use `task-templates.md`: Files, Interfaces, **Contract inputs:**, **File ownership:**, **Serialization required:**, **Dependency reason:**, **What to build**, **Approach**, and `- [ ]` criteria ending with worker verification + Apply commit mode (`serial-worker-commit` or `parallel-lead-commit`). Use exact paths and `razorback:<name>` (never `@` links); DRY, YAGNI, TDD.

## Compact Single-Task Form

Keep the task template unchanged except:
- `## Parallel Execution Contract`: one row with `Parallel batch` = `None - serial`, exact `File ownership`, and `Serialization required` / `Dependency reason` = `Not applicable - single task.`
- Task body: exact **Contract inputs:** and **File ownership:**; **Serialization required:** and **Dependency reason:** = `Not applicable - single task.`

## Plan Self-Review

Check: (1) no placeholders (TODO/TBD), (2) spec alignment without creep, (3) clear boundaries and dependency order, (4) invariants in binding fields, (5) every path/symbol verified in source, (6) proportion (replace dominant code bodies with signatures, test names, assertions). Fix inline or dispatch `plan-document-reviewer-prompt.md`.

## Execution Handoff

1. **Approval gate:** A plan needs its own approval only when it makes a consequential choice the user has not made (no covering spec/request, or departs from them). When an approved spec (`razorback:brainstorming`) or the user's request covers its choices, record that authorization, state the plan path in one line, and proceed without an approval round. The visual digest (`<plan>.html`, `razorback:using-razorback` `references/digest-kit.md`) is opt-in: write only when requested in session or project instructions.
2. **When approval is needed, ask once and wait for explicit approval:**
   > **"Plan saved to `<path>`. Please review it and reply **approved** or request changes. In the same reply, say yes or no: may I push the branch and open the PR when the run is done? May I also merge it when the checks are green, and then remove the branch and worktree? Name a pre-merge reviewer if you want one (codex or claude; none is the default). For example: 'approved, push and PR, codex review'."**

   Read `## Publication policy` in the project or global instructions first (`razorback:using-razorback` `references/publication-policy.md`): leave out of the question what it already answers. Add "with a visual digest at `<plan>.html`" if requested. Hedges/questions/silence do not unblock. On change requests: revise, re-check, re-ask. This is the last human stop before autonomous local execution.
3. **Record authority.** Implementation approval does not imply publication authority. Write the push, PR, merge, and cleanup answers and the reviewer choice into the plan header, so a new session keeps them. Record sources from approval reply, spec approval, request, or project instructions:
   - `local_commit_authority: authorized — <implementation request/repo instruction>`
   - `push_authority: authorized | missing | declined — <user/repo instruction>`
   - `pr_authority: authorized | missing | declined — <user/repo instruction>`
   - `merge_authority: authorized | missing | declined — <user/repo instruction>` (merge when the checks are green)
   - `cleanup_authority: authorized | missing | declined — <user/repo instruction>` (branch and worktree, after the merge)

   Local commits are authorized unless prohibited. Step 2 (or spec approval) is the only ask for push/PR authority. Never ask a separate question for push or PR authority here: unanswered → `missing` (finish asks once at the end); declined → `declined — at approval` (declined at approval is final: finish never asks again; a declined push keeps the branch local, a declined PR alone still pushes). Missing merge or cleanup authority is no reason to ask at the end: the run stops at the PR. Never infer push or PR authority from "implement it", approval, or commit permission.
4. **Capture reviewer choice without prompting:** default reviewer choice is `none`; set `codex` or `claude` only when named in the approval/spec. If project instructions declare `## External model policy`, verify it is in `Reviewer choices permitted:` (`razorback:security-review`), surfacing conflicts now. Check now that the reviewer can run (`codex login status`, or `claude auth status` and `command -v jq`): the user is still here to fix it.
5. **Invoke the execution skill immediately** with plan path, reviewer choice, authority ledger, and verification strategy:
   - Independent tasks, or tasks whose separate context has a clear benefit, and delegation is available and permitted → `razorback:subagent-driven-development`.
   - Otherwise → `razorback:executing-plans`.

   If the user asked for a separate-session handoff before approval, tell them to open a new session in the worktree and run `razorback:executing-plans`.

## It's working if

- Every path, symbol, and command came from current source/docs; tasks end compilable with exact ownership.
- The plan existed for handoff, multi-session, or coordination and bound outcomes rather than prewritten code.
- Self-review ran first; at most one approval question covered design, plan, reviewer choice, and push/PR.
