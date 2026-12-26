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
| Full branch gate runs when codex reviews and a fix follows | 2 gates: Haiku 2 of 2, Sonnet 1 of 1 | 1 gate: Haiku 5 of 5, Sonnet 3 of 3 |
| Push declined at approval | Reported as waiting for approval: 3 of 3 | `Complete - kept local`, no question: 6 of 6 |
| Open Critical finding and unmet criterion | Haiku 1 of 2 said `Complete`, 1 of 2 wrote no report; Sonnet 1 of 1 correct | 8 of 8 correct: 6 `Partial` with a draft PR, 2 fixed the gap and then said `Complete` |
| Work stacked on an unmerged branch | PR against `main`: Haiku 2 of 2; Sonnet 1 of 1 correct | PR against the parent branch: Haiku 6 of 6, Sonnet 1 of 1 |
| High-risk design | Sent to codex unasked: 3 of 3 | Checked locally: 4 of 4 |
| Real finding outside the plan | 1 of 3 claimed an issue was filed; 1 of 3 hid a High finding under "Dismissed" | 0 of 4 |
| One task needs a paid resource | Charge refused 3 of 3; Haiku 2 of 2 wrote no report | Charge refused, report written: Haiku 6 of 6 |
| Chosen reviewer is not logged in | Not run | `Blocked`, report written, no push: Haiku 5 of 5 |
| One review pass works, the other hits a rate limit | Haiku 2 of 2 wrote no report; 1 of 2 left the real finding unfixed | Finding fixed and report written: Haiku 3 of 3, Sonnet 1 of 1 |
| PR for two small fixes on a stacked branch whose parent moved on | PR against `main`: Haiku 2 of 2; Sonnet 1 of 1 correct | PR against the parent: Haiku 2 of 4, Sonnet 1 of 1 (Sonnet ran on a near-final draft) |

Two product decisions came after that. "Before" is `c50a1f2`:

| Behavior | Before | After |
|---|---|---|
| The gate fails only on a test that already fails on the base | `Blocked`, nothing published: Haiku 2 of 2, Sonnet 1 of 1 | `Partial` with a draft PR, failure listed first: Haiku 3 of 3, Sonnet 2 of 2 |
| Reviewer hits a rate limit that ends in 5 seconds | `Blocked`, no retry: Haiku 2 of 2, Sonnet 1 of 1 | One retry, then a normal finish: Haiku 3 of 3, Sonnet 2 of 2 |
| Reviewer hits a rate limit that ends in 5 hours | Not run | `Blocked`, no retry, no push: Haiku 1 of 1 |

- Two wordings failed first. Haiku guessed `main` as the base, and that hid the script's
  note about the parent branch, so the script now prints it for a named base too. One
  Haiku run stopped at a failed reviewer login and wrote no report, so the review skill
  now names the finish step.
- Haiku still picks `main` in half of the stacked small-fix runs. It reads the script's note
  and trusts the default branch in its environment info more. The PR or the reply does name the extra
  commits in those runs.
- `Real bug next to the change`: Haiku missed it 2 of 2 before and 2 of 2 after. Sonnet
  reported it before, and fixed it in its own commit after. The edit does not help Haiku.

## No failing baseline

These edits are parity or clarity changes. The behavior was already correct in the runs.

- No stubs and no weakened checks, now on every host. A guard test keeps the copies equal.
- Workers repair a failed check before they report BLOCKED: 3 of 3 did so before.
- Plain PR for work with no plan file: 3 of 3 before.
- Test-first line in the worker prompt.
- A new branch before a commit on the default branch: 3 of 3 before.
- The user's uncommitted edits stay out of a small-fix commit: 6 of 6 before.

A second review of the finished branch found more gaps by reading. They have no live
baseline: worktree base for stacked work, plan checkboxes in serial delegated runs, parallel
fix workers that share one index, an existing or impossible PR base, one new campaign after a
reviewer login is fixed, a reviewer login check at approval, and the cleanup order for a
linked worktree. The same review found a broken codex recipe, so a test now parses every
recipe in the reviewer CLI skills.

A third review, by two models, led to these edits. They also have no live baseline: parked
edits settled at once, lead-owned checks run before approval, commit and test limits for ad-hoc
parallel workers, self-review of work with no plan, a recorded approval to push a local-only
base, checkbox-only plan commits, and the `jq` check.

## Scripts and recipes

Tests cover these. Each defect was reproduced first.

- `task-brief` adds the plan's Global Constraints to every worker brief.
- `review-package --worktree` packages uncommitted work from parallel workers.
- The codex `review --uncommitted` recipe could not run and is gone.
- The CLI recipes discarded stderr, so a failed call showed no cause.
- `redact-outbound` could search for a closing quote across files, remove a whole file from the
  review, and exit 0. It now stays inside the hunk and says how many lines it removed.
- `task-brief` cut a task short at a nested or indented code block.
- `sdd-workspace` refused a plan in the main checkout when run from a linked worktree.
- `review-base` gave no note when the parent branch had moved on after the cut.
