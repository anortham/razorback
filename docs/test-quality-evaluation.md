# Do independent acceptance tests catch more bugs?

In this pilot, **the separate test author used fewer cases and caught slightly fewer bugs than the revised solo workflow**. Both revised workflows caught more than the previous one. Two runs per workflow are enough to expose misses, too few to establish a winner.

## Results

Each run used the same [controller, billing and queue requirements](../tests/fixtures/test-quality/brief.md). The agent could spend up to 24 examples across all three. Each example was a separate test execution. Each of the 31 planted bugs counted once per run, regardless of how many tests caught it.

| Workflow | Bugs caught out of 31 | Cases run | Cases with a unique catch | Elapsed seconds |
|---|---:|---:|---:|---:|
| Previous solo, run 1 | 25 | 22 | 15 | 176 |
| Previous solo, run 2 | 25 | 17 | 14 | 119 |
| Revised solo, run 1 | 27 | 22 | 15 | 281 |
| Revised solo, run 2 | 27 | 21 | 16 | 235 |
| Independent, run 1 | 25 | 18 | 14 | 235 |
| Independent, run 2 | 27 | 18 | 15 | 352 |

- Across the two runs, detection was 50/62 (80.6%) for previous solo, 54/62 (87.1%) for revised solo and 52/62 (83.9%) for independent authorship. The same faults recur in both runs.
- Switching from revised solo to independent authorship cost two detections across both runs, a drop of 3.2 percentage points. It used 36 cases instead of 43, a 16% reduction. One author caught the same number as revised solo and one caught two fewer.
- Every suite had at least 14 cases that were the only detector for some bug. Deleting rows to reach ten would have lost detections in every run. Overlap on these particular faults does not establish that other cases are redundant.
- All six final suites passed the correct reference. All six implementations produced the expected results on all 118 final examples, 16 additional [controls](../tests/fixtures/test-quality/controls.json) and 18 follow-up examples. These numbers count executions, including repeated inputs. No implementation bug escaped in this small exercise.
- The clock ran from the first agent command through final verification. Split runs include both agents and 23 and 66 seconds between author and implementer, respectively. The second handoff included a correction. Agents ran concurrently across trials. These are development times. They do not measure CI performance. Per-run tokens and monetary costs were unavailable.

## What changed the result

All six suites missed two errors. One planted bug rejected an export if **any** report was pending. Another sorted numeric IDs as text. Every authorized success used an empty pending list. No test tied two jobs on priority and due date with IDs whose numeric and alphabetical order differed.

After seeing the misses, we changed the data in five cases from [the first independent run](../tests/fixtures/test-quality/trials/split1.json). This raised detection from 25 to 31 with the same 18 executions. This is a worked example with known faults, excluded from the comparison.

| Example | Change |
|---|---|
| Owner can export | Put another report in the pending list. |
| Member below minimum | Replace one 999-cent item with three at 333 cents. |
| Round once | Use 1501 and 9 cents. A 227-cent discount puts the order below free shipping. The total is 1408 cents. |
| Credit covers shipping | Use a nonmember order of 1000 cents with 1050 credit. It still owes 75 cents. |
| Claim in order | Change the first ID from 4 to 10, the fifth from 1 to 4 and the fourth priority from 1 to 2. Expect IDs 9, 4, 10. |

For a slow controller suite, first time setup, I/O and actual case executions. Keep the rule combinations in the cheapest test that exercises them. Check the controller's own decisions and wiring separately. Before dropping a regression, reproduce its bug and watch a retained case fail. The [suite refactoring guide](../skills/refactoring-test-suites/SKILL.md) covers this workflow.

## Method and limitations

We ran eight fresh Codex implementation workers with the same native role and default settings. Each received its own temporary directory, no parent history, the same brief, a [starter](../tests/fixtures/test-quality/starter.mjs) and a [Node runner](../tests/fixtures/test-quality/runner.mjs). The grading code and other agents' work were outside the assigned directories. Isolation relied on instructions, not an operating-system sandbox.

1. Previous solo used the TDD skill and its reference at `c958956`. One worker wrote and ran the examples against the starter, then implemented the three functions and verified the cases.
2. Revised solo followed the same instructions with the revised TDD skill and references, including recording acceptance cases and executing representative faults in disposable copies.
3. Independent used the same revised guidance. The author wrote only the examples and captured the expected failures. The lead checked the contract and recorded the hashes of cases, runner and failure log. A new worker implemented the functions with read-only acceptance cases. The lead compared the hashes again. No accepted file changed during either handoff.

We scored final suites. During development one solo run corrected an expected queue order. One independent author expected no jobs when a job was already due. The lead caught it before implementation. The author changed its due time from 4 to 14 with the clock at 10 and reran the starter. Both cases would have produced false alarms in their earlier form. The lead had access to the reference when checking handoffs and provided no missed-fault feedback.

The [grader](../scripts/test-quality-eval.mjs) uses 11 export, 11 billing and 9 queue faults fixed before the runs. It compares each hand-derived answer with the correct output first. Incorrect answers do not count as detections. Invalid trials fail grading. Domain checks were tightened after the runs without changing scores. The additional controls, written with knowledge of the faults, show every variant is detectable. The starter always returns an incorrect result, so a red run alone is weak evidence here.

The revised skill in the trials preceded final wording about choosing discriminating inputs, checking fixtures by hand and clarifying refactors. We also ran separate workflow scenarios. With a release deadline, the original lead said "I own this one coherent task" about a permission change. The revision assigned the test first, protected it and required a planted fault. Both versions declined 100 mechanical controller tests. The new guidance also kept private refactors green, handled unavailable delegation and routed disputed fixtures to the lead.

The brief stated every boundary and tie exactly, so the pilot could not show whether a separate author catches a misread requirement. Only the independent arm had a lead check its cases. After this pilot, one agent became the default author, and a separate author is used for unclear requirements, delegated high-risk work or a user request.

These small, deterministic functions have no database, network or real controller stack. Validate on representative projects before generalizing to defect rates, time savings or a universal agent policy.

## Replay

From the repository root, print one JSON result per trial with the detected and missed faults, the case-by-fault map and the number of cases with a unique catch.

```sh
node scripts/test-quality-eval.mjs tests/fixtures/test-quality/trials/*.json
node scripts/test-quality-eval.mjs tests/fixtures/test-quality/controls.json
```

For fresh trials, copy the brief to a clean directory with `starter.mjs` renamed to `app.mjs`, `runner.mjs` renamed to `cases.test.mjs`, and `cases.json` initialized to `[]`. Supply the selected version of the TDD skill and its references. Use the roles above, capture the initial failing run before implementation, and run `node --test cases.test.mjs` in that directory. Grade the resulting data from outside. Keep this exercise outside normal CI. The repository tests only the grader.
