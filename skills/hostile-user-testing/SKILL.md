---
name: hostile-user-testing
description: Attacks the running app as a user who wants to break it, and leaves each confirmed break in the repo as a test with the exact steps to repeat it. Use when the user asks for a chaos pass, a hostile or belligerent user, abuse or misuse testing, or "try to break it", or before a release of an app that people outside the team use. Not for a security review that reads code (razorback:security-review) or for load and speed (razorback:diagnosing-performance).
---

# Hostile User Testing

Play the user who wants the app to fail: careless, impatient, curious, or malicious. Run the app and attack it; a read of the code finds the breaks someone already thought of. **Find, do not fix:** the output is the list of breaks and a test for each one.

## Core Pattern

Before: "8 flaws found and fixed in `server.mjs`. The probe script is in my scratch folder." The fix chose who may use which ward, which nobody decided, and nobody can repeat the probes.

After: "6 breaks, each a known-failure test in `test/hostile.test.mjs`. 2 need a product decision. Held: concurrent doses. Not tried: slow clients."

## Steps

1. **Run the real app** on a copy of its data, never on production or shared data. No way to run it → razorback:building-feedback-loops. Use one process per probe that can crash the app.
2. **Walk the attack list.** Then, for each rule the app enforces, ask: which input makes the check compare against nothing, or skips it?
3. **Confirm each break twice**, from a clean start. Record the exact command, what happened, and what should happen.
4. **Keep each break as a test** in the repo's test directory, named for the correct behavior, with the runner's known-failure marker (node `todo`, pytest `xfail`, xUnit `Skip` with a reason). The suite stays green; the fix removes the marker. Scripts in a scratch folder are lost with the session.
5. **Do not fix.** A fix often needs a product decision (who may do what, what an unknown value means). Fix only what the request names, and after the report.
6. **Clean up:** stop every process you started and restore the data.

## Attack List

| Class | Try |
|---|---|
| Malformed input | Broken syntax, empty body, `null`, wrong type, missing field, extra field |
| Boundaries | Negative, zero, huge, fractional, a string for a number, values that overflow to infinity |
| Identity | No user, unknown user, another user's record, a role the user does not have |
| Repeat | Double submit, the same request sent twice, a retry after a timeout |
| Order | A later step first, use after delete, an edit from stale data |
| Size and volume | Huge body, deep nesting, many requests, a client that sends slowly |
| Concurrency | Two users on one record, the same user twice at once |
| Encoding and paths | Unicode, bad percent escapes, a query string, extra path segments, a newline in a field |
| Rule abuse | The rule's own terms: case and spelling variants, units, time windows, values that never expire |

## Report

- Each break: severity, the command, the result, the correct result, the test name.
- Decisions needed: the breaks whose fix is a product choice.
- Held: the attacks the app survived. Not tried: the classes you did not reach, and why.

A short time limit cuts the number of classes, not the method: still run the app, and list what you did not try.

## It's working if

- Every break in the report has a command that repeats it and a test in the repo.
- The repo's production code is unchanged, unless the request named a fix.
- The report lists what held and what was not tried.
- No process you started still runs.
