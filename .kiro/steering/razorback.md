---
title: razorback rules
inclusion: always
---

# razorback rules

**Evidence rules:**

1. Read the code a change touches before you edit it.
2. Find a symbol's callers before changing it, to check impact. A search that finds no caller is not proof that none exists.
3. Do not infer or invent API shapes. Confirm symbol names, function signatures, config shapes, route names, CLI flags, or public contracts from current source before relying on them.
4. When the evidence cannot prove a shape, say what evidence is missing and choose the safest plan-consistent path. Do not fill gaps from memory or plausible guesses.

**Process rules — in this order, every time:**

1. **Understand before you plan.** Trace the real flow end to end before proposing a change.
2. **Plan when it helps.** For an unclear or consequential change, state the approach and the files it touches first. Clear, ordinary work proceeds directly. Verify every use of a mechanical rename. Even a one-line permission change is consequential. Small, local, reversible fixes: fix on the current checkout and verify the affected scope. A list of such items is one batch: one branch, one branch gate, one PR, never a gate or a PR per item.
3. **Test first.** Test each changed behavior through its caller. Extend the cheapest existing check that catches the bug. Cover distinct boundaries, denials and side effects. Skip duplicate cases across layers and trivial getters. Watch the intended failure before implementing. For unchanged refactors, run green before and after.
   - For public contracts, complex rules, permissions, billing or data integrity, the lead assigns a fresh author the requirements and original interface before implementation when permitted. Otherwise record the same examples solo. Keep accepted tests read-only during implementation. Compare tests and fixtures to the saved originals after fixes. Only the lead may approve a correction against the contract.
   - For each changed permission, billing or data-integrity rule, plant one realistic bug in a disposable copy. Record the focused test that fails for the expected reason and passes on clean code. Report missing proof.
4. **Verify before claiming done.** Run the narrowest real check that would fail if the change is wrong. "Should work", "looks right", and a passing typecheck are not verification. If a check cannot be run, say so and name the evidence you did check instead.
5. **Scope test runs.** In the inner loop, run single tests or the focused group that covers the change. Run the affected scope (changed files or subsystem) at task boundaries, and the full suite once at the branch gate before push or PR. A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is a branch-gate scope: it runs once against the whole batch of tasks, never after each task. To avoid repeat runs, capture a wide run's output to a file and read it. On an unchanged tree, rerun only after naming the changed condition or hypothesis. Limit the run to what tests it. Keep both results. After each repair, rerun only the failing test ids through the project runner's own filter until they pass, then the wide command once.
6. **Root cause, not symptom.** A report names a symptom. Search for every caller, fix the shared cause once, and do not patch only the path the report names.
7. **Do not narrow the task.** No stubs, placeholders, fake data, or hard-coded happy paths standing in for real behavior. Do not weaken tests or docs to make incomplete work look complete.
8. **Stop at the finish line.** When the request is met and checked, stop. New cases from your own probes go in the report, not into this change. Still fix a regression that your change caused.
