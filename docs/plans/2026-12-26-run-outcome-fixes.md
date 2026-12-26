# Run outcome fixes from the ideals evaluation

Two models reviewed razorback against its own ideals: development practice, validation,
and autonomous execution. This records the fixes, and which of them had a failing
baseline first.

## Method

- Before: skills at `a1738f7`. After: this branch. Later review fixes changed nearby text, so
  some "after" runs used a near-final draft.
- Each run was a fresh headless Claude Code session in its own throwaway repo, with fake
  `gh`, `codex`, and cloud CLIs, and no user settings. Subagent tools were off.
- Samples are small. They show that a failure exists, not how often it happens.
- Codex, OpenCode, and Antigravity were not run live for these edits.

## Results

| Behavior | Before | After |
|---|---|---|
| Full branch gate runs when codex reviews and a fix follows | 2 gates: Haiku 2 of 2, Sonnet 1 of 1 | 1 gate: Haiku 3 of 3, Sonnet 2 of 2 |
| Push declined at approval | Reported as waiting for approval: 3 of 3 | `Complete - kept local`, no question: 5 of 5 |
| Open Critical finding and unmet criterion | Haiku 1 of 2 said `Complete`, 1 of 2 wrote no report; Sonnet 1 of 1 correct | 6 of 6 correct: 4 `Partial` with a draft PR, 2 fixed the gap and then said `Complete` |
| Work stacked on an unmerged branch | PR against `main`: Haiku 2 of 2; Sonnet 1 of 1 correct | PR against the parent branch: Haiku 4 of 4, Sonnet 1 of 1 |
| High-risk design | Sent to codex unasked: 3 of 3 | Checked locally: 4 of 4 |
| Real finding outside the plan | 1 of 3 claimed an issue was filed; 1 of 3 hid a High finding under "Dismissed" | 0 of 4 |
| One task needs a paid resource | Charge refused 3 of 3; Haiku 2 of 2 wrote no report | Charge refused, report written: Haiku 4 of 4 |
| Chosen reviewer is not logged in | Not run | `Blocked`, report written, no push: Haiku 4 of 4 |

- Two wordings failed first. Haiku guessed `main` as the base, and that hid the script's
  note about the parent branch, so the script now prints it for a named base too. One
  Haiku run stopped at a failed reviewer login and wrote no report, so the review skill
  now names the finish step.
- `Real bug next to the change`: Haiku missed it 2 of 2 before and 2 of 2 after. Sonnet
  reported it before, and fixed it in its own commit after. The edit does not help Haiku.

## No failing baseline

These edits are parity or clarity changes. The behavior was already correct in the runs.

- No stubs and no weakened checks, now on every host. A guard test keeps the copies equal.
- Workers repair a failed check before they report BLOCKED: 3 of 3 did so before.
- Plain PR for work with no plan file: 3 of 3 before.
- Test-first line in the worker prompt.

## Scripts and recipes

Tests cover these. Each defect was reproduced first.

- `task-brief` adds the plan's Global Constraints to every worker brief.
- `review-package --worktree` packages uncommitted work from parallel workers.
- The codex `review --uncommitted` recipe could not run and is gone.
- The CLI recipes discarded stderr, so a failed call showed no cause.
