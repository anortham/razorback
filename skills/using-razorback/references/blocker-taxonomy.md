# Blocker Taxonomy

Reference for autonomous execution with or without a goal runner: what counts as a real stop-and-report blocker versus a decide-and-log judgment call. Long-running autonomy is the default workflow behavior; `/goal`, `/loop`, and similar runners may add persistence mechanics, but they are not prerequisites for continuing work.

A blocker is real only when the agent cannot resolve it through reasonable plan-consistent judgment. For recoverable failures, diagnose, repair, and rerun while a safe path remains; classify a blocker only after those paths are exhausted. If a reasonable path exists, take it and log the choice.

## Baseline failures

A failed baseline is evidence to investigate, not an automatic blocker. Repair a relevant, recoverable failure when the approved task safely covers it, then rerun the baseline. If an unrelated failure cannot be repaired within scope, record its command and evidence and continue only when an isolated affected-change check proves the task. Otherwise stop when the failure is unresolvable and reliable verification cannot continue. An isolated affected-change check does not waive a required branch gate. Publication with a failing gate is allowed only as a draft PR, for a failure proven on the base commit too (`razorback:finishing-a-development-branch` Step 1). Do not classify the first failed run as unrecoverable.

## What a blocker stops

A blocker stops the blocked task and the tasks that depend on it, not the run. Finish every other task first, then take the run through its finish step, which reports what is not done. End the whole run early only when the blocker makes the remaining work unsafe or pointless, such as a plan whose approach no longer holds.

## Real blockers (stop and report)

1. **Credentials / auth / env broken** — a required command fails on environmental grounds (missing token, unreachable service, wrong toolchain version) and the plan doesn't say how to recover.
2. **Destructive action not authorized by the plan** — deleting data, force-pushing, dropping tables, running a migration in prod, any action that puts unrelated user work or data at risk, or any irreversible action outside the plan's explicit scope.
3. **Plan-contradicting data** — codebase reality contradicts a load-bearing plan assumption in a way that invalidates the approach (e.g. plan says "modify X", but X was replaced last week and the plan's strategy no longer applies).
4. **Safety-critical ambiguity** — two plausible interpretations with non-trivial cost if chosen wrong (security boundary, data integrity, billing, auth flow), AND the plan doesn't disambiguate.
5. **Unresolvable test failures** — repeated fix attempts do not converge, the failure is not explained by a plan-level issue the agent can flag-and-skip, and no further strategy is available.
6. **Spending money** — a purchase, a subscription, a paid resource, or a usage charge the plan does not authorize. Approval of the task is not approval of the charge.
7. **Product decision you cannot infer** — the options give users materially different results, and the request, spec, plan, code, and conventions do not settle it. A choice that is cheap to change later is not a blocker: decide and log it.

For review-loop caps, the canonical three-way cap contract is in `razorback:subagent-driven-development` Step 3 ("Cap adjudication").

## Not a blocker (decide + log in the morning report)

- Naming, style, or minor design choices
- A detail the plan doesn't spell out but has an obvious plan-consistent answer
- Ambiguity that is neither safety-critical nor a product decision (#7) — pick the plan-consistent option
- A failing review iteration — retry with reframed context; if still failing, flag the task and continue with others
- An adjacent bug on the path — fix if small, flag if not
- A better approach than the plan's Approach — take it when it keeps the binding parts (acceptance criteria, Interfaces, Contract inputs, file ownership, Global Constraints, approved architecture) and changes no behavior outside the task (other callers, error cases), and log it; when it would change a binding part, follow the plan and propose the alternative in the report
- An external reviewer finding the lead judges as false positive — dismiss with reason in the report
- Any situation where a reasonable plan-consistent path exists once the agent reads the code, checks the plan, and makes the call

## Bias rules

- **When in doubt, press on and flag.** A line in the morning report is always cheaper than a false wake-up.
- **Never silently swallow a judgment call.** Every non-obvious decision ends up in the report with file:line + reason.
- **If you can reason your way through it, it is not a blocker.** Take the best plan-consistent path and keep going.
