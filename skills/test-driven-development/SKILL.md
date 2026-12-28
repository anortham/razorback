---
name: test-driven-development
description: Tests observable behavior first and adds a fault check for risky changes. Use when implementing a feature or bugfix, refactoring, or changing tests or mocks.
---

# Test-Driven Development (TDD)

Write the test first. Watch it fail. Write minimal code to pass.

**Core principle:** A failure shows what the test can catch. Check the expected outcome against the requirement.
**Interface rule:** The interface is the test surface.

## When to Use

**Always:** new features, bug fixes, refactoring, behavior changes.

**Planned exceptions (explicit in the user request or plan, and logged):** throwaway prototypes, generated code, configuration files. "Skip TDD just this once" is rationalization.

**No-test-surface exception:** TDD remains the default for features, bug fixes, refactoring, and behavior changes. A missing existing test is not an exception. Create a suitable automated test surface when one can cover the behavior. Only when automation is unsuitable for the observable behavior, not merely absent from the current test suite, may you check it manually; record why automation is unsuitable and a concrete observable before-and-after result. Stricter project instructions can prohibit this exception. It does not waive tests for other behavior in the same change.

**Refactoring with no behavior change:** the tests that already cover the behavior are the proof. Run them green before and after. If none cover it, first write a test that passes on the current code. Do not invent a failing test.

## Choose the tests before implementation

Read [writing-good-tests.md](writing-good-tests.md) when writing or changing tests or mocks. List the observable rules that change and find which tests already protect each. Extend the cheapest effective test. Add a case only for a distinct risk. Consider boundaries, denials, failures and effects that must **not** happen. Keep related outcomes of one action together.

One agent normally writes the tests and the code.

| Change | What it needs |
|---|---|
| Routine feature or fix, such as a new endpoint, flag or field built like its siblings | The cycle below. |
| High-risk rule: permissions, billing or data integrity | The same cycle, with the expected examples taken from the requirement before coding, plus a [fault check](writing-good-tests.md#the-mutation-check) for each changed rule, even for a one-line fix. |

A rule is high-risk when a mistake lets the wrong person act, charges a wrong amount, or loses, duplicates, corrupts or wrongly links stored records. Ordinary validation, formatting, filtering and display of stored data are routine.

Use a separate test author only when delegation is available and permitted, and one of these is true:

- The requirement can still be read in more than one way after you ask or check the contract.
- A high-risk task is already delegated to an implementer.
- The user asks for one.

Then follow [independent acceptance](independent-acceptance.md).

## The Iron Law

```
NO BEHAVIOR CHANGE WITHOUT A FAILING TEST FIRST WHEN AUTOMATION IS SUITABLE
```

If you implemented changed behavior first, discard your premature implementation and restart from the test. Preserve unrelated work.

## Red-Green-Refactor

**Understand before testing.** Inspect the function, its callers, and nearby tests with native search and file reads. A separate author starts from the contract and the pre-change caller instead of the proposed solution.

### RED — one minimal failing test

```typescript
test('returns the result when the third attempt succeeds', async () => {
  let attempts = 0;
  const operation = async () => {
    attempts++;
    if (attempts < 3) throw new Error('fail');
    return 'success';
  };
  expect(await retryOperation(operation)).toBe('success');
  expect(attempts).toBe(3);
});
```

One behavior, clear name, real code (mocks only when unavoidable). `test('retry works')` against a `jest.fn()` chain tests the mock, not the code.

### Verify RED — MANDATORY

Run only the new test: the project runner narrowed with its own filter (file, name pattern, or id). Confirm the expected assertion fails because the behavior is missing. If it passes, check whether the behavior already exists. Fix setup errors before counting a failure. For an interface that does not exist yet, add the smallest surface that compiles, then watch the assertion fail. Send any dispute about a protected case to the lead.

### GREEN — minimal code

```typescript
async function retryOperation<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; i < 3; i++) {
    try { return await fn(); } catch (e) { if (i === 2) throw e; }
  }
  throw new Error('unreachable');
}
```

No `options?: { maxRetries, backoff, onRetry }` the test did not ask for. No refactoring other code, no "improving" beyond the test.

### Verify GREEN — MANDATORY

Same narrowed command until the test passes; output pristine (no errors or warnings). Test fails → fix code, not test. When the task's tests are all green, run the assigned worker scope once on the final tree. Scope fails → rerun only the failing test ids until they pass, then the scope once more (razorback:systematic-debugging Phase 4).

### REFACTOR — after green only

Remove duplication, improve names, extract helpers. Keep the test surface on the caller-facing interface, not private internals. Stay green; add no behavior. Then the next failing test.

## Good Tests

| Quality | Good | Bad |
|---------|------|-----|
| **Minimal** | One scenario, including its effects | A test per getter or assertion |
| **Clear** | Name describes behavior | `test('test1')` |
| **Shows intent** | Demonstrates desired API | Obscures what code should do |

## Common Rationalizations

| Excuse | Reality |
|--------|---------|
| "Too simple to test" | Simple code breaks. Test takes 30 seconds. |
| "I'll test after" | Tests passing immediately prove nothing. |
| "Tests after achieve same goals" | Tests-after = "what does this do?" Tests-first = "what should this do?" |
| "Already manually tested" | Ad-hoc ≠ systematic. No record, can't re-run. |
| "Deleting X hours is wasteful" | Sunk cost fallacy. Keeping unverified code is technical debt. |
| "Keep as reference, write tests first" | You'll adapt it. That's testing after. Delete means delete. |
| "Need to explore first" | Fine. Throw away exploration, start with TDD. |
| "Test hard = design unclear" | Listen to test. Hard to test = hard to use. |
| "TDD will slow me down" | TDD faster than debugging. Pragmatic = test-first. |
| "Manual test faster" | Manual doesn't prove edge cases. You'll re-test every change. |
| "Run the whole scope after every edit to be safe" | The edit's test is the inner loop. The scope runs once when it passes; the full suite once at the branch gate. |
| "This task touched the UI, so run the browser suite now" | A slow suite (browser, end-to-end, real database) runs once at the branch gate against all tasks. Per task, run the focused tests for the change. |
| "Existing code has no tests" | A missing test is not an exception. Add a test for the behavior. |

## Red Flags - STOP and Start Over

For changed behavior, stop if you wrote code first, can't explain the failure, or added tests later. Restart the affected change test-first. Preserve other people's work. Green characterization tests for unchanged behavior are intentional.

## Verification Checklist

- [ ] Each changed behavior has a test at the cheapest layer that can catch its bug
- [ ] Saw the expected failure for changed behavior and preserved the acceptance examples
- [ ] Wrote minimal code to pass each test
- [ ] Required verification scopes pass; output pristine
- [ ] Tests use real code (mocks only if unavoidable)
- [ ] Relevant edge cases and errors covered, with executed fault evidence for high-risk rules

Apply the checklist to changed behavior. Record any allowed exception and report missing evidence.

## When Stuck

| Problem | Solution |
|---------|----------|
| Don't know how to test | Inspect nearby tests. Write the wished-for API, then the assertion first. In an approved autonomous run, pick the smallest plan-consistent test shape, log it, and stop only for blocker-taxonomy ambiguity. |
| Test too complicated | Design too complicated. Simplify interface. |
| Must mock everything | Code too coupled. Use dependency injection. |
| Test setup huge | Extract helpers. Still complex? Simplify design. |
| Don't know existing patterns | Read nearby tests and follow their organization |

**Bug found?** Root-cause it with razorback:systematic-debugging, then write the failing reproduction test and follow the cycle when automation can cover the behavior. If no suitable automated test surface exists, use the no-test-surface exception and record its required evidence.

## Final Rule

Changed behavior requires a test that failed first when automation is suitable. Preserve green coverage for unchanged behavior. Log any exception under the rules above.
