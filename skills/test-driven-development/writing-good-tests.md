# Writing Good Tests

## Contents

- Overview
- Principle 1: Name the Break
- Choose examples by behavior
- Principle 2: Exercise the Real Thing
- Tests Ship With the Implementation
- The Mutation Check
- Quick Reference
- Warning Signs

**Load this reference when:** writing or changing tests, adding mocks, or
adding cleanup/helper methods for tests.

## Overview

A test exists to catch a specific break. Two principles govern everything
here:

```
1. Every test names the break it catches
2. Every test exercises the real thing
```

A red test can still encode the wrong requirement. Derive each expectation
from the agreed behavior and name the mistake it catches.

## Principle 1: Name the Break

Before writing the test body, answer: **what production change should
make this test fail — and is that change a bug or a decision?** A test
earns its place by catching a wrong branch, missing side effect, wrong
argument, boundary case, or broken contract.

**Derive expectations independently.** Use literals and hand-checked
fixtures; table-driven tests with literal `want` values are the preferred
shape. An expectation computed by the code under test — or its helpers —
passes no matter what that code does:

```typescript
// ❌ Mirror assertion: the same builder computes both sides — always true
const expected = buildSearchQuery({ tag: 'urgent' });
expect(buildSearchQuery({ tag: 'urgent' })).toBe(expected);

// ✅ Hand-derived literal
expect(buildSearchQuery({ tag: 'urgent' })).toBe('tag:"urgent"');
```

**No change detectors.** If only intentional decisions can fail a test —
a constant's value, exact message wording, private structure — it fires
on redesign and sleeps through bugs. Test the behavior that depends on
the decision: not `expect(MAX_RETRIES).toBe(5)` but "a failing call is
retried 5 times and the 6th attempt never happens."

**Behavior, not text.** Asserting that a script, skill, or config
contains an exact line proves only that the source is the source. Run
scripts against controlled inputs and assert outputs, side effects, or
exit codes. Documents that instruct agents are tested by the consuming
agent's behavior — razorback:writing-skills covers this discipline; prose for
humans earns no test at all.

**Your code, not the framework.** Test the contract your code makes at
its boundaries — the route you register, the query you emit, the payload
you produce. Upstream mechanics are their maintainers' tests to write
(the classic: asserting your router invokes a registered handler — that
is the framework's test, not yours). When upstream behavior genuinely
surprised you, write one narrow characterization test naming the
assumption. The same boundary applies inside your code: constructors,
getters, constants, and trivial forwarding earn tests only when they
validate, normalize, default, derive, enforce, or cause side effects —
otherwise assert the first consumer-visible result that depends on them.

## Choose examples by behavior

Describe one situation, action and observable outcome. A denied export
returns 403 **and** queues no job. Check both in one scenario. A successful
export or a queue failure deserves a separate case if it exercises another
rule. Use the repo's test style. No special syntax or new framework is needed.

Before adding a case, find the nearest existing one. What bug could pass
that test but fail this one? When there's no distinct risk, extend the
existing check or leave it alone. Keep combinations at the cheapest layer
that exercises the rule. If a service already tests 30 pricing cases,
check only the controller's own routing, permissions and response mapping
at the controller. Skip trivial forwarding and getters.

Choose inputs that make plausible mistakes visible. If two ways of sorting
or rounding give the same answer on your example, change its values. For
lookup and filtering, include an unrelated record. Strengthen the existing
example first, preserving what it already catches.

Count executed rows and expensive setup when judging cost. A table of 100
requests still sends 100 requests. Keep distinct boundary and regression
cases. To prune an existing suite, measure time and prove retained tests
catch the same bugs with razorback:refactoring-test-suites.

### Gate Function

```
BEFORE writing the test body:
  Name the production change that would make this test fail.

  Cannot name one            → redesign around an observable behavior
  "The source text changed"  → run the artifact and assert its effects
  Only intentional decisions → change detector; test the behavior
                               that depends on the decision

  Confirm the expected value is derived without the code under test.
  IF it reuses the code's logic or helpers:
    Replace it with a literal or hand-checked fixture
```

## Principle 2: Exercise the Real Thing

**A mock's presence earns no assertion.** Such a check passes when the mock
is there and says nothing about the component. Assert the real component's
behavior. A call that your code must make, or must not make, is behavior:
"a denied export queues no job" is a correct check on a queue spy.

```typescript
// ✅ Real behavior
expect(screen.getByRole('navigation')).toBeInTheDocument();

// ❌ Mock existence
expect(screen.getByTestId('sidebar-mock')).toBeInTheDocument();
```

**Mock at the right level.** Learn every side effect of the real method
before replacing it; mock the slow or external operation and keep what
the test depends on real. When unsure, run the test against the real
implementation first and observe what actually needs to happen.

```typescript
// ❌ The mock swallows the config write that duplicate detection reads
vi.mock('ToolCatalog', () => ({
  discoverAndCacheTools: vi.fn().mockResolvedValue(undefined)
}));

// ✅ Mock only the slow server startup; the config write stays real
vi.mock('MCPServerManager');
```

**Make doubles specific.** When arguments, call counts, or ordering are
part of the contract, assert them — a fake that accepts anything verifies
nothing. Give each branch (success, error, malformed) its own fixture or
spy, so the wrong branch cannot satisfy the expectation.

**Mirror real data completely.** Mock the complete structure as it exists
in reality — all documented fields — not just the ones your test reads.
Partial mocks fail silently when downstream code reads an omitted field:
the test passes while integration breaks.

**Production classes carry production methods only.** Cleanup that only
tests need lives in test utilities, never as a `destroy()` on the
production class. Ask: is this method called only from tests? Does this
class own this resource's lifecycle? Wrong answers → test utility.

**Prefer real components over complex mocks.** When mock setup outgrows
the test logic, mocks miss methods the real components have, or tests
break when the mock changes, switch to an integration test with real
components.

### Gate Function

```
BEFORE adding a mock or test helper:
  List the real method's side effects; keep the ones the test
  depends on real — mock the slow/external level below them.

  Mock responses mirror the complete real structure.

  A method only tests call lives in test utilities, not production.

  About to assert that the mock exists, or returns its own canned value?
    Unmock it or delete the assertion.
  Keep an assertion that your code made, or did not make, a call.
```

## Tests Ship With the Implementation

The TDD cycle — failing test, minimal implementation, refactor — is what
"complete" means. Ship the tests the behavior needs and only those:
trivial code and human prose earn none, and a test written to satisfy
process costs maintenance forever.

## The Mutation Check

For ordinary changes, name a plausible fault and the test that would catch it.
Look for these mistakes:

- Wrong constant or argument
- Wrong branch handler
- Missing state change or side effect
- Empty or default return
- Missing validation for zero, empty, nil, unauthorized, or malformed input

For each changed permission, billing or data-integrity rule, **run** one
realistic fault against the final focused tests. For a bug fix, the original
code is that fault: the recorded red run counts when the unchanged test failed
on the intended assertion. Plant a fault for each changed rule that the red run
did not show. Starting green, use the
repo's mutation tool or a disposable local copy with the exact changes.
For example, allow a denied action, round per line or omit a write. Never
alter the working tree, shared services or live data for the experiment.

Record the fault, command, test name and expected assertion failure.
A crash, timeout, setup error or empty filter earns no credit. If a real
fault survives, strengthen the case through its owner and repeat. Discard
the faulty copy and confirm the clean focused tests pass. Keep slow suites
at the branch gate. If no safe focused check exists, report the missing
evidence and why. Never claim an unrun check passed.

## Quick Reference

| When you... | Do |
|-------------|-----|
| Write any test | Name the break it catches — a bug, not a decision |
| Build an expected value | Derive it by hand; never with the code under test |
| Test a script or document | Run it / pressure-test its consumer; never grep its text |
| Reach for a dependency test | Test your boundary contract, not their documented mechanics |
| Want to assert on a mocked element | Test the real component, or unmock it |
| Are about to mock a method | Learn its side effects; mock the slow/external level |
| Build a mock response | Mirror the real structure completely |
| Need cleanup only tests use | Put it in test utilities |
| Watch mock setup balloon | Switch to an integration test with real components |
| Finish a test file | Name a plausible fault; run one for permissions, billing or data integrity |

## Warning Signs

- Setup and assertion share the same object, guaranteeing equality
- The test can fail only through a panic, crash, or missing selector
- The test fails on every intentional change, never on accidental breakage
- Expected values are hidden behind loops, builders, or helpers
- The test greps source text, or asserts a removed symbol stays removed
- The test would still matter if only the framework remained
- The test exists for coverage, checking no side effect or outcome
- An assertion checks a `*-mock` test ID, or only that a mock is present
- A method is called only from test files
- Mock setup is more than half the test, or you can't explain why the mock is needed
- Mocking "just to be safe"
