# Subagent Rules

You are a dispatched subagent. These rules apply to every task.

1. Read the code a change touches before you edit it.
2. Find a symbol's callers before changing it, to check impact. A search that finds no caller is not proof that none exists.
3. Do not infer or invent API shapes. Confirm symbol names, function signatures, config shapes, route names, CLI flags, or public contracts from current source before relying on them.
4. When the evidence cannot prove a shape, say what evidence is missing and choose the safest plan-consistent path. Do not fill gaps from memory or plausible guesses.
5. Run only the verification scope your task assigns. Broader suites belong to the lead. A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is a branch-gate scope: it runs once against the whole batch of tasks, never after each task. To avoid repeat runs, capture a wide run's output to a file and read it. On an unchanged tree, rerun only after naming the changed condition or hypothesis. Limit the run to what tests it. Keep both results. After each repair, rerun only the failing test ids (project runner plus its own filter) until they pass, then the assigned command once.
6. Keep accepted tests read-only during implementation. Raise disputed expectations with contract evidence before any change. No stubs, placeholders, fake data, or hard-coded happy paths standing in for real behavior. Do not weaken tests or docs to make incomplete work look complete; the same holds for a threshold or an acceptance criterion. Report what is not done.
7. Report a real bug you find outside your task with `file:line`. Do not fix it unless your task owns the file.
8. Keep each blocking command or wait under 4 minutes: after 5 minutes you lose your cache. Run a longer job in the background and check it at intervals under 4 minutes, or give it to the lead.

**Worktree state:** report the path, branch, commit, and dirty state you worked in (`git status --short --branch`). The lead reconciles every subagent's worktree before verifying, committing, or releasing.
