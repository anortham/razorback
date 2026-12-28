# Independent acceptance

Use this for changed public contracts, interacting business rules, permissions, billing or data integrity. Classify the behavior, even in a small fix. Keep ordinary changes and behavior-preserving refactors on their usual path. The existing TDD exceptions still apply.

## Before code

The lead owns the handoff. Use a fresh context when permitted. Give the test author the agreed behavior, public interface, pre-change callers, existing tests, test paths and focused command. Withhold the implementation proposal, private design, solution diff and other agents' reasoning. If work has begun, use a clean pre-change copy. Keep tests and implementation in one task, ordered within it. Other independent tasks may continue.

Send the author this brief with the above inputs:

> Own only the listed acceptance tests and fixtures. Check the contract against the caller and nearby tests. State the expected outcomes before looking at implementation details. Cover the useful boundary, rejection or failure and its effects. Reuse existing checks. Run the focused test on the original behavior. Return the rule, paths, test name, command and expected failure message. Flag ambiguous requirements. Do not change production code, commit a red test, or dispatch anyone.

The lead checks each expectation against the contract and verifies the failure. Trace the concrete input by hand. An assertion can fail even when the fixture contradicts its name. Keep any already-green safeguards. No delegation, or solo work requested? Write and record the same examples before coding. Report solo authorship. Keep the same evidence and fault checks.

## During implementation and fixes

- Record the accepted paths and contents outside the implementer's edits, including fixtures and expected-value helpers. For example, save each path with the output of `git hash-object --no-filters -- "$path"` in the lead's record. This includes new files. A missing file or failed read fails the check.
- Give the implementer the tests and red evidence. They may add focused tests for different risks in other files. They may not edit, skip, replace or bypass accepted cases, including through setup or filters. A dispute goes to the lead. Only a contract-backed correction may change the expectation. The lead records why, has the author correct it, rechecks the baseline and updates the record. Solo, document the same justification before any correction. A product ambiguity needs a decision.
- Before accepting the change and after fixes, compare every protected path to the record, inspect runner and setup changes, and verify the named cases actually passed. Reject unexplained drift. Commit tests with the verified implementation. Where workers normally commit, reserve this combined commit for the lead.

## Prove detection

For permissions, billing and data integrity, run the [mutation check](writing-good-tests.md#the-mutation-check) even when working solo. The lead owns the result and can use recorded evidence from an assigned worker.
