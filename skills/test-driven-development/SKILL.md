---
name: test-driven-development
description: Enforces test-first development with a failing test before production code. Use when implementing any feature or bugfix (before coding), or writing/changing tests or mocks.
---

# Test-Driven Development (TDD)

Write the test first. Watch it fail. Write minimal code to pass.

**Core principle:** If you didn't watch the test fail, you don't know if it tests the right thing.
**Interface rule:** The interface is the test surface.

## When to Use

**Always:** new features, bug fixes, refactoring, behavior changes.

**Planned exceptions (explicit in the user request or plan, and logged):** throwaway prototypes, generated code, configuration files. "Skip TDD just this once" is rationalization.

**No-test-surface exception:** TDD remains the default for features, bug fixes, refactoring, and behavior changes. A missing existing test is not an exception. Create a suitable automated test surface when one can cover the behavior. Only when automation is unsuitable for the observable behavior, not merely absent from the current test suite, may you check it manually; record why automation is unsuitable and a concrete observable before-and-after result. Stricter project instructions can prohibit this exception. It does not waive tests for other behavior in the same change.

**Refactoring with no behavior change:** the tests that already cover the behavior are the proof. Run them green before and after. If none cover it, first write a test that passes on the current code. Do not invent a failing test.

## The Iron Law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST WHEN AUTOMATION IS SUITABLE
```

Wrote code before the test? Delete it. Not as "reference", not "adapted" while writing tests. Implement fresh from tests.

## Red-Green-Refactor

**Understand before testing.** Inspect the function, its callers, and nearby tests with native search and file reads. Skip only if you just wrote the code.

### RED — one minimal failing test

```typescript
test('retries failed operations 3 times', async () => {
  let attempts = 0;
  const operation = () => {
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

Run only the new test: the project runner narrowed with its own filter (file, name pattern, or id); never invent a runner. Confirm the test fails (not errors), with the expected message, because the feature is missing (not a typo). Passes → you are testing existing behavior; fix the test. Errors → fix, re-run that test until it fails correctly.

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
| **Minimal** | One thing. "and" in name? Split it. | `test('validates email and domain and whitespace')` |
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

Code before test; test after implementation; test passes immediately; can't explain why the test failed; tests added "later"; any excuse from the table above. **All of these mean: Delete code. Start over with TDD.**

## Verification Checklist

- [ ] Every new function/method has a test
- [ ] Watched each test fail for the expected reason (feature missing, not typo)
- [ ] Wrote minimal code to pass each test
- [ ] Required verification scopes pass; output pristine
- [ ] Tests use real code (mocks only if unavoidable)
- [ ] Edge cases and errors covered

Can't check all boxes? You skipped TDD. Start over.

## When Stuck

| Problem | Solution |
|---------|----------|
| Don't know how to test | Inspect nearby tests. Write the wished-for API, then the assertion first. In an approved autonomous run, pick the smallest plan-consistent test shape, log it, and stop only for blocker-taxonomy ambiguity. |
| Test too complicated | Design too complicated. Simplify interface. |
| Must mock everything | Code too coupled. Use dependency injection. |
| Test setup huge | Extract helpers. Still complex? Simplify design. |
| Don't know existing patterns | Read nearby tests and follow their organization |

**Bug found?** Root-cause it with razorback:systematic-debugging, then write the failing reproduction test and follow the cycle when automation can cover the behavior. If no suitable automated test surface exists, use the no-test-surface exception and record its required evidence.

**Writing or changing any test?** Read [writing-good-tests.md](writing-good-tests.md): name the production change that would fail the test; derive expected values by hand, never with the code under test; assert behavior, never the mock; finish with the mutation check.

## Final Rule

Production code requires a test that existed and failed first when automation is suitable. Other exceptions must be explicit in the user request or approved plan and logged. The no-test-surface exception requires its stated evidence and yields to stricter project instructions. Missing exception language is not a mid-run permission stop; follow TDD or classify the issue under the blocker taxonomy.
