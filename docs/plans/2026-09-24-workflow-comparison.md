# Workflow comparison: lighter default vs current workflow

Notes for the comparison item in `TODO.md` under "Default workflow reduction".
The experiment has not started. This file records the fixed inputs first, so the
current-workflow arm stays reproducible after the skill defaults change.

## Baseline

- Current workflow: tag `v0.44.4`, commit `07335cf3a8878ffadbfc39b8ea2e86f812e4f4c1`.
- Pinned on 2026-09-24, before any skill edit for the workflow reduction.
- Commits after the tag and before this file change only `docs/site/`, its test,
  one `CLAUDE.md` line, and `.memories/`. No skill, hook, agent, or rule copy changed.
- Lighter default: commit `20f46ab7066b818a08464f24a0041b44516ca1a8` (0.58.0 plus one docs commit).
- Pinned on 2026-12-26, before the skill edits on branch `ecc-review-fixes`. Do not
  replace this arm with a later commit.
- The two arms differ by every change since `v0.44.4`, not only the workflow
  reduction. Report the result as a comparison of the two versions.

## Fixed per run

Record each value once per run. Keep it the same across both arms.

| Input | Value |
|---|---|
| Model and effort | |
| Harness and version | |
| Repository and commit for the task | |
| Task input (prompt, verbatim) | |
| Acceptance checks | |
| Goldfish and code-kb availability and config | same in both arms |

## Check the acceptance checks

Do this for each task before a paid run.

- The check fails on the starting commit and on a plausible incomplete fix. It passes
  on a known good solution.
- The agent gets the original task and the normal project checks. It never sees the
  acceptance check or the known good solution. Run the check after the agent stops.
- For a task taken from history, give the agent a checkout without the later commits,
  branches, or other copies of the solution.
- When every run in both arms passes a task, report its cost and call its quality
  result inconclusive. Do not report equal quality.

## Failed runs

- Keep every timeout and crash in the results.
- An agent failure counts as not accepted.
- Label an infrastructure failure, such as a provider outage, separately. Repeat both
  arms of that pair and keep the original record.

## Task classes

Select 8 to 12 tasks. Start with existing transcripts, then add replays.

- Small repairs
- Changes in unfamiliar modules
- Cross-file changes
- Resumed work

## Measures

- Accepted outcome (yes/no) against the acceptance checks
- Defects found after acceptance
- Human corrections and review time
- Elapsed time
- Input, output, and cache tokens (actual, from logs)
- Documents generated that the task did not need

Workflow-evaluator scores show rule compliance, not software quality. Do not use
them as an outcome measure.

## Budget

Paid replays need an approved budget before they start. Transcript analysis needs none.

## Results

| Task | Class | Arm | Check proven | Accepted | Run status | Defects | Human time | Elapsed | Tokens in/out/cache | Extra docs |
|---|---|---|---|---|---|---|---|---|---|---|

Report quality and cost by task class, including losses and inconclusive results.
