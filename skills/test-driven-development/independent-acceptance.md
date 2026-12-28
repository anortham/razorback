# Independent acceptance

Use this when `SKILL.md` calls for a separate test author. All other work stays with one agent. The existing TDD exceptions still apply.

Accepted tests are the acceptance cases that the lead approved for the current change, with their fixtures and helpers. An import, name or setup edit that an approved refactor needs is the lead's to make or assign. It must leave the inputs and expected values unchanged.

## Before code

The lead owns the handoff. Use a fresh context. Give the test author the agreed behavior, public interface, pre-change callers, existing tests, test paths and focused command. Withhold the implementation proposal, private design, solution diff and other agents' reasoning. If work has begun, use a clean pre-change copy. Keep tests and implementation in one task, ordered within it. Other independent tasks may continue.

Send the author this brief with the above inputs:

> Own only the listed acceptance tests and fixtures. Check the contract against the caller and nearby tests. State the expected outcomes before looking at implementation details. Cover the useful boundary, rejection or failure and its effects. Reuse existing checks. Run the focused test on the original behavior. Return the rule, paths, test name, command and expected failure message. Flag ambiguous requirements. Do not change production code, commit a red test, or dispatch anyone.

The lead checks each expectation against the contract and verifies the failure. Trace the concrete input by hand. An assertion can fail even when the fixture contradicts its name. Keep any already-green safeguards.

**New interface.** The author cannot see an assertion fail when the method does not exist yet. The lead adds the agreed signature, with a body that returns an obviously wrong value or throws, before the handoff, or accepts a failure that names only the missing symbol. In a shared checkout, add the signature, so the tests compile for other workers. The implementer sees each assertion fail before writing the behavior, and leaves no placeholder body.

**New worktree.** A new worktree holds only committed files, so the uncommitted tests are not in it. The lead copies them in before the implementer starts, or gives the implementer the path of saved copies to copy in first.

## During implementation and fixes

- Record the accepted paths and contents outside the implementer's edits, including fixtures and expected-value helpers. For example, save each path with the output of `git hash-object --no-filters -- "$path"` in the lead's record. This includes new files. A missing file or failed read fails the check.
- Give the implementer the tests and red evidence. They may add focused tests for different risks in other files. They may not edit, skip, replace or bypass accepted cases, including through setup or filters. A dispute goes to the lead. Only a contract-backed correction may change the expectation. The lead records why, has the author correct it, rechecks the baseline and updates the record. A product ambiguity needs a decision.
- Before accepting the change and after fixes, compare every protected path to the record, inspect runner and setup changes, and verify the named cases actually passed. Reject unexplained drift. Commit tests with the verified implementation. Where workers normally commit, reserve this combined commit for the lead.

## Prove detection

For permissions, billing and data integrity, run the [mutation check](writing-good-tests.md#the-mutation-check). The lead owns the result and can use recorded evidence from an assigned worker.
