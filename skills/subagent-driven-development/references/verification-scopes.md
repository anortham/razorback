# Verification Scope Contract

Razorback is language-agnostic: the target repo supplies concrete commands through its docs and the plan's Verification Strategy. Use these labels in worker prompts and reports.

| Scope | Owner | When |
|---|---|---|
| `worker-red-green` | Implementer | Prove the new or changed behavior during TDD with the lowest-cost repo-defined command |
| `worker-ceiling` | Implementer | Maximum scope a worker may run without lead assignment; once on the final tree, not after each edit |
| `affected-change` | Lead | Touched files, changed subsystem, or repo-defined affected area after a coherent batch, and over the whole branch diff before an external review |
| `branch-gate` | Lead | Broad confidence before handoff, push, or PR; once per run, in the finish skill, after any external review fixes |
| `expensive-specialist` | Lead | Slow domain gates (browser, end-to-end, real database, or anything longer than a few minutes): once against the whole batch at the branch gate, never after each task, plus whenever an escalation trigger fires |

Rules:
- A suite that takes longer than a few minutes is never a `worker-ceiling` or `affected-change` scope, even when the repo's default test command runs it. Narrow the command to the changed area for those scopes and leave the slow run to `branch-gate` or `expensive-specialist`.
- Workers never own `affected-change`, `branch-gate`, or `expensive-specialist`. A broad command a worker runs for diagnostics is labeled diagnostic, not acceptance evidence.
- A failing assigned gate is work, not a stop: the worker repairs and reruns, and reports BLOCKED when attempts do not converge. Change a gate only when the plan explicitly says so. A failing run is never acceptance evidence.
- Each worker report states the invariant every assigned gate proves; replay or metric evidence separates hard-gate metrics from report-only metrics.

Verification ledger, maintained by the lead:

```markdown
| Scope | Invariant | Command | Commit | Result | Time |
|-------|-----------|---------|--------|--------|------|
```

A passing entry for the same HEAD and scope is reusable instead of rerunning an expensive command, if no tested file changed since the run. HEAD does not show uncommitted edits: note `dirty` beside the commit when the tree had any, and rerun the scope after a later edit. A new HEAD makes the affected scopes stale. A failing wide run is worked from its captured output: failing ids first, then the wide command once (razorback:systematic-debugging Phase 4).
