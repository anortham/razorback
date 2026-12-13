# Analysis Heuristics

## Contents

- Pass-Through Modules
- Duplicated Logic
- Wrong Abstraction Level
- Tests Reaching Past The Caller-Facing Interface
- Speculative Seams
- Shotgun Surgery
- Swallowed Errors
- Primitive Obsession
- Over-Decomposition
- Additive-Only Changes
- Repeated Review Findings
- When Not To Act

Use these checks when Gate Mode finds structural relevance, when Candidate Mode is requested, or during an Audit Mode sweep. The point is not to decorate the plan. The point is to decide whether a structural change is real, useful, and local enough to justify itself.

Each heuristic's `Find it` line names the evidence to gather with search and file reads. A search with no result is not proof.

## Pass-Through Modules

Smell: the module mostly forwards calls, renames values, or wraps behavior with no local policy.

Find it: the symbol's body only forwards; its callers gain nothing from the layer.

Evidence: deleting it does not shrink caller burden and usually just removes a layer of ceremony.

Do not act when the boundary is needed for protocol, ownership, or test isolation.

Tests: wrapper-only tests are weak. Prefer tests through the caller-facing interface.

## Duplicated Logic

Smell: the same policy, parsing, or validation shows up in multiple files.

Find it: search for the rule or validation concept, then read each implementation — hits across multiple files are the evidence.

Evidence: the same business rule changes in multiple places. Trace each decision to its owner. Centralize one refund deadline used by both checkout and support. Keep unrelated deadlines separate even if both equal 30 days.

Do not act when the duplication is temporary, intentionally divergent, or part of a staged migration.

Tests: shared behavior should be tested once through the shared interface, not copied across call sites.

## Wrong Abstraction Level

Smell: callers need to know implementation details, or a helper exposes the wrong amount of behavior.

Find it: read the symbol for the interface shape; read its callers for what every caller is forced to know.

Evidence: the API shape leaks storage, transport, or orchestration details that callers should not own.

Do not act when a simple private helper is enough and no one is being forced to understand internals.

Tests: tests should talk to the level the caller actually uses, not the level that is easiest to mock.

## Tests Reaching Past The Caller-Facing Interface

Smell: tests mock internals, assert private state, or poke at methods callers never use.

Find it: search for the callers of the internal helper — test files in a private helper's caller list are the smell.

Evidence: refactors break tests even when behavior does not change.

Keep focused tests for a real boundary, external side effect, or algorithm failure that callers cannot isolate. Also test integration through the caller.

Tests: move the test to the caller-facing interface whenever possible. The interface is the test surface.

## Speculative Seams

Smell: a new abstraction, plugin point, or adapter appears before the variation exists.

Find it: search for the implementations and callers of the interface — one implementation alone cannot justify removal. Check which obligations would move to callers.

Evidence: only one implementation exists, no real caller need is present, and the seam adds indirection.

Do not act when the seam is required by an actual protocol, ownership boundary, or compatibility contract.

Tests: every seam should earn a test that proves the variation or the boundary is real.

## Shotgun Surgery

Smell: one behavior change requires edits in many files.

Find it: search for every caller and test the symbol reaches — a wide reach for a single rule is the signal.

Evidence: the same rule, shape, or guard is scattered across call sites or duplicated branches.

Do not act when the many-file change is the actual product change, such as an intentional API move.

Tests: shotgun surgery is often a sign that the test surface or module boundary is too wide.

## Swallowed Errors

Smell: a catch block, fallback, or guard hides failure and the code keeps going as if nothing happened.

Find it: a text search for `catch`, `except`, or `|| default` patterns scoped to the area (for example `rg -n 'catch|except' <area>`), then read each hit's enclosing symbol.

Evidence: the failure is logged, ignored, or converted into a default value without a clear recovery path.

Do not act when the fallback is intentionally best-effort and the loss is acceptable by design.

Tests: assert the error path or explicit fallback. Silent failure is usually a bug with a nice blazer on.

## Primitive Obsession

Smell: raw strings, numbers, and flags carry hidden invariants that are repeated everywhere.

Find it: a text search for the validation or parsing snippet (for example `rg -n '<snippet>'`); then search for the callers of the shared parser; the snippet hits missing from its caller list skip the parser.

Evidence: the same validation or parsing appears in multiple callers.

Do not act when the value is genuinely trivial and adding a type would only create ceremony.

Tests: value objects or typed wrappers should be tested at their interface, where invariants live.

## Over-Decomposition

Smell: the code was split into many tiny pieces, but the pieces did not buy any leverage.

Find it: one file lists many tiny symbols; their callers form chains of single-caller hops.

Evidence: caller code gets longer, the number of seams grows, and no complexity actually disappeared.

Do not act when small pieces are independently meaningful or when a pipeline step needs its own test surface.

Tests: if the module is shallow, end-to-end interface tests usually matter more than tests for each fragment.

## Additive-Only Changes

Smell: new code gets added without integrating with or removing the old path.

Find it: search for the callers of the old symbol — zero remaining callers means a dead path; read both paths to confirm the overlap.

Evidence: two paths now do the same thing, or dead code remains next to the new path.

Do not act when the overlap is a deliberate rollout step with a clear cleanup boundary.

Tests: prove the old path is gone, or prove the new path is the only one that matters.

## Repeated Review Findings

Smell: the same architecture comment keeps showing up in reviews.

Find it: not a code search — check `docs/adr/`, review notes, and Goldfish recall for the same comment recurring across diffs.

Evidence: reviewers keep pointing at the same seam, wrapper, coupling pattern, or test smell across different diffs.

Do not act when the finding is one-off or caused by a narrow bug fix that does not generalize.

Tests: repeated findings often justify a candidate or an ADR instead of another local patch.

## When Not To Act

Stop when the deletion test says the module still earns its keep and the change is already local.

Stop when the proposed fix would introduce a speculative seam, an adapter with no real variation, or a wider blast radius than the problem.

Stop when the issue is not repeatable, not caller-visible, or not worth the cost of changing the interface.
