# Fix loop, review cap, and adjudication

Part of `razorback:subagent-driven-development` Steps 3–4. Read it before every fix round, even when you read it earlier in this session: it holds the resume path, the scoped re-review, the cap-adjudication procedure, and the campaign boundary, and your memory of it does not survive compaction.

## Routing a fix

Send `fix-prompt.md` (this skill directory) with the findings to the saved implementer via the harness follow-up path (`references/harness-dispatch.md`); it keeps its orientation context. Iterations 1–3 preserve context; the 4th attempt is a fresh reframed dispatch with the prior-commit pointer (see below).

## Scoped re-review

1. Gate the fix report: covering tests, exact command, output. Missing evidence bounces the report; that is not a fix iteration.
2. Build the fix diff: `"$SKILL_DIR/scripts/review-package" PLAN_FILE FIX_BASE HEAD` by its absolute path (`FIX_BASE` = the head the previous review saw). In `parallel-lead-commit`, use `PLAN_FILE <snapshot> --worktree <owned paths>` with the `snapshot` ID the previous package printed.
3. Verdict every prior finding ADDRESSED or NOT ADDRESSED with file:line. "Attempted" is not ADDRESSED.
4. Inspect only the fix diff for new breakage.
5. Observations outside the fix diff never extend the loop: ledger them at observed severity; Critical/Important go to cap adjudication; a blocker-taxonomy match parks that task and its dependents.
6. Write the fix-round ledger line (`references/ledger.md`).

## Review cap and cap adjudication

**Review cap: 3 iterations.** If the 3rd iteration still fails:

1. **Reframed 4th attempt:** dispatch a fresh implementer with reframed context (`./fix-prompt.md`, "Reframed-Context Attempt") and a prior-commit pointer. The 4th attempt's value is the reframing — skip it if no honest reframe exists.
2. **Cap adjudication** (only at the cap, if the 4th attempt fails or is skipped): rule each open finding explicitly:
   - **Contested** (wrong or not required by the plan) → record, continue.
   - **Real but deferred** (no later task builds on it) → record, continue. Critical or Important severity, or an acceptance criterion it breaks: the task is not complete, leave that checkbox unticked, and the run ends `Partial`.
   - **Real and load-bearing** (later tasks depend on it) → blocker taxonomy #5 for this task and its dependents.

Every ruling is a `cap ruling` ledger line (`references/ledger.md`) and appears in the morning report's "Blockers hit"; an unruled open finding is a broken run.

## Review campaign boundary

The routine scoped fix review here does not start a review campaign: three context-preserving attempts plus the optional reframed 4th attempt, each with lead-only scoped re-review. If a review reopens broad discovery or dispatches an external reviewer, invoke `razorback:managing-review-campaigns` first: one immutable campaign setup, count every external CLI call, close on terminal status.
