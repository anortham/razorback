# Design Principles

The well-known principle names, and where razorback applies each one. Use the name when it helps a person; judge the code by the question.

| Principle | In plain words | The question razorback asks |
|---|---|---|
| KISS | The simplest design that does the job | Does this keep complexity local? |
| YAGNI | Do not build for a need that does not exist yet | Did this avoid speculative extensibility? Did new seams earn their keep? |
| DRY | One rule lives in one place | Does a change to one rule touch one place? Code that only looks alike is not a duplicate. |
| Single responsibility (S) | A module has one reason to change | Does this keep complexity local? |
| Open/closed (O) | Add behavior without edits to tested code, at a seam that exists for a real reason | Did new seams earn their keep? |
| Liskov substitution (L) | Any implementation of an interface works where the interface is used | Are tests written through the same interface callers use? |
| Interface segregation (I) | A caller sees only what it uses | Is the caller-facing interface smaller than the behavior it unlocks? |
| Dependency inversion (D) | Depend on an interface at a real boundary (network, clock, storage) | Did new seams earn their keep? |
| Separation of concerns | Each part handles one topic | Does this keep complexity local? |
| Law of Demeter | Talk to your neighbors, not to their internals | Is the caller-facing interface smaller than the behavior it unlocks? |
| Fail fast | Reject bad input at the boundary, loudly | Did it fix the structural cause, not only the symptom? |

A principle is a means. A single implementation can protect a real protocol or ownership boundary. Remove a wrapper when deletion removes complexity without shifting work to callers.
