---
name: architecture-quality
description: Evaluates module depth, coupling, and interfaces, producing a plan gate verdict, ranked refactor candidates, or an ADR. Use when planning or reviewing non-trivial code changes, refactoring module boundaries, cutting complexity or duplication, or when repeated findings signal coupling.
---

# Architecture Quality

Three modes: **Gate Mode** before non-trivial planning and during review; **Candidate Mode** when structural friction is real and a concrete refactor deserves review; **Audit Mode** when cleanup is itself the request ("reduce complexity," "find duplication") and no change is in flight.

**Core principle:** The interface is the test surface. Prove behavior through the caller-facing interface. Keep focused algorithm tests for failures callers cannot isolate.

When a change affects ownership, dependencies, data, or operations, read [boundary checks](boundary-checks.md). Apply only the relevant checks.

Supporting files: `architecture-language.md` (vocabulary); `analysis-heuristics.md` (Gate Mode finds structural signals, or Audit Mode sweeps); `interface-design.md` (more than one plausible interface lane, or blast radius medium/high); `deepening.md` (a candidate is accepted: classify dependencies, choose the test strategy across the seam); `design-principles.md` (SOLID, KISS, YAGNI, and DRY mapped to the checklist questions).

## Fast Exit

Only for docs wording, formatting, manifest version bumps, fixture updates with no behavior change, typo fixes, or rote migrations with no behavior or interface change. Anything else runs Gate Mode.

## Gate Mode

```markdown
## Architecture Quality

**No Architecture Impact:** [why this is mechanical or behavior-local]
```

or

```markdown
## Architecture Quality

**Affected modules:** ...
**Caller-facing interface:** ...
**Depth/locality check:** ...
**Test surface:** ...
**Seams/adapters:** ...
**Rejected shortcuts:** ...
**Architecture risk:** low / medium / high
```

A private calculation fix within the existing contract can use the short form.
A new failure mode for callers needs the full form, even for a one-line change.
In the full form, name the owner, inputs, outputs, failure behavior and tests.

## Review Checklist

These six questions are the canonical compact checklist. They are duplicated verbatim at every architecture-quality enforcement point: the worker self-review in `subagent-driven-development/implementer-prompt.md`, the lead inline review in `subagent-driven-development/SKILL.md`, and the standalone reviewer prompt in `requesting-code-review/code-reviewer.md`. If you edit the questions here, update those three copies to match.

- Does this keep complexity local?
- Is the caller-facing interface smaller than the behavior it unlocks?
- Are tests written through the same interface callers use?
- Did new seams earn their keep?
- Did this avoid speculative extensibility?
- Did it fix the structural cause, not only the symptom?

## Candidate Mode

```markdown
### Candidate: [Name]

**Files:** ...
**Current friction:** ...
**Deletion test:** ...
**Proposed module/interface:** ... (after acceptance only)
**Why this improves locality/leverage:** ... (expected benefit)
**Test surface:** ...
**Risk:** low / medium / high
**Strength:** strong / worth exploring / speculative
**Recommendation:** fold into current plan / split into separate plan / reject for now
```

Candidates are approval-gated. Folding non-required candidates into the current plan requires user approval unless the current task cannot be completed correctly without it. Autonomous execution records non-required review-time candidates instead of prompting mid-run.

## Audit Mode

Finds friction and emits candidates; never implements during the sweep.

1. **Read `docs/adr/` first.** Respect each architecture decision record (ADR). Reopen only with evidence of changed assumptions, a new requirement, or measured harm. Cite the decision and evidence. Keep the decision in force until replaced. If absent, note it and continue.
2. **Scope the sweep.** List the files and top-level symbols of the named area. No area named → rank by recent churn (`git log --oneline` over a meaningful window) and caller count (a search for the callers of entry points) together; high-churn, high-caller first. State the scope — do not boil the whole repo.
3. **Hunt by smell, not by file.** Walk `analysis-heuristics.md`; each heuristic's `Find it` line names the evidence to gather. Apply the deletion test to every shallow-looking module.
4. **Do not design interfaces during the sweep.** Describe the current owner, caller burden and desired outcome. Omit the proposed module/interface field until acceptance. Then use `interface-design.md` for design choices.
5. **Emit ranked candidates** in the Candidate Mode template, ordered by strength, ending with the single top recommendation and why.

Rank by strength.

- **Strong** — The deletion test removes complexity. Two copies of one rule needed the same fix twice.
- **Worth exploring** — The problem exists but the benefit is uncertain. Confirm whether two conflicting tax rates follow the same rule.
- **Speculative** — Only a pattern matches. Similar names alone do not justify a change.

Stop when another pass adds no candidates. Report what you skipped. An audit can find no useful changes.

## Durable Decisions

Write a short ADR in `docs/adr/` (next `ADR-NNNN`, or the repo-local convention) when an accepted candidate changes module/interface shape, a rejected candidate has a load-bearing reason, a new seam or adapter is established, or repeated findings show a rule future agents should not rediscover. Not for minor cleanup or a fast-exit gate.

```markdown
# ADR-NNNN: [Decision]

## Context
What structural problem or repeated finding led here.

## Decision
What we will do, or what we are rejecting.

## Consequences
What this makes easier, what it makes harder.

## Applies To
Files/modules/patterns affected.

## Future Agents
What agents should do or avoid when touching this area.
```

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "This change is small, skip the gate" | Small diffs move boundaries too. If the work is not on the Fast Exit list, run Gate Mode. |
| "I'll fold this refactor in while I'm here" | Candidates are approval-gated. Record the candidate; do not silently widen the plan. |
| "The audit should just fix what it finds" | An audit sweeps and emits candidates. Implementation starts only after approval. |
| "That ADR is old, ignore it" | Age alone proves nothing. Cite evidence before reopening the decision. |
| "More candidates looks more thorough" | Manufactured findings bury the real ones. No friction found is a valid result. |

## It's working if

- Every non-trivial plan or review carries a Gate Mode block — `No Architecture Impact` with a reason, or the full shape with a risk rating.
- Refactor work started only from an approved candidate, never from "while I'm here".
- Audit sweeps ended with ranked candidates and one top recommendation, not code changes.
- Accepted boundary changes left an ADR behind.
