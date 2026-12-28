# Behavior tests and independent acceptance

**Base branch:** main
**Spec:** The user requested risk-based independent tests, protection against weaker checks, actual mutation checks, fewer overlapping tests and a measured comparison. This plan records those requirements.
**Architecture Quality:** Keep one testing policy in razorback:test-driven-development. The lead coordinates a test author before implementation. Guard against a shared interpretation error and duplicate work.
**Authority:** Implementation requested. Local commit, task branch push, PR and merge when green authorized by project policy. No cleanup or release. No external reviewer selected.

## Global Constraints

Keep routine work direct, honor host limits, preserve green refactors and scoped runs. Avoid a new always-on skill, dependencies, production data and CI model calls. A change in count alone earns no credit.

## Verification Strategy

Use fresh agent pressure scenarios before and after. Run focused Node guard tests for affected rules, then npm test once for the branch. Slow agent trials are a separate local evaluation. Security scope uses gitleaks on the diff. No dependency changes.

## Parallel Execution Contract

| Ownership | Order | Reason |
|---|---|---|
| Lead owns skill edits, prompts, rule copies, README, evaluation and reports. | Serial | Freeze faults before seeing test output. Recheck policy after baseline. |
| Each participant owns only a separate temporary trial directory. | Parallel across trials | No shared state. In split trials the test author hands off before implementation. No worker commits. |

## Acceptance checks

- [x] Record the current decisions on overlapping coverage, time pressure, exceptions and disputed expectations.
- [x] Exercise ordinary, consequential, urgent, delegated and single-agent paths. Review prevents silent edits to acceptance tests and requires concrete fault evidence for high-risk changes.
- [x] Compare the baseline, revised solo and split workflows on the same contracts with hidden faults, correct controls, case counts and timing. Disclose limits and preserve a replay path.
- [ ] Verify the integrated change, review it and commit the checked files together.

## Trial protocol

Use two fresh runs per arm of the combined three-rule brief and a limit of 24 named inputs per run. All use the same native implementation worker type and defaults. Copy only the assigned files into each scratch directory. Keep the grading script out of the packet. Its 31 fault variants and the public brief were fixed before any trial. Exclude false alarms against the correct control from detections. Check completed code separately against hidden inputs. No retries for a better score. Preserve the original results for disputed cases. A split run uses a fresh worker for implementation after recording the acceptance file digest. Compare each case's detected faults, cases with a unique catch, total cases and wall time. Report the sample as descriptive. Do not infer deletion safety from overlapping detections.
