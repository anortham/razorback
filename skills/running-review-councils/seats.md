# Seats

One section per seat. The lead pastes the section into that seat's prompt. Every seat reports only what it can show with `file:line` or a command and its output.

## security

- Input that crosses a trust boundary without a check: injection, path traversal, unsafe deserialization.
- A login or permission check that is missing, or present on one route and absent on another route to the same record.
- One user's access to another user's data.
- Secrets, tokens, or keys in code, config, or logs.
- Sensitive data sent to a third party or kept longer than its use.
- New dependencies: source, upkeep, known vulnerabilities.

## audit-and-logging

Apply the rules of razorback:logging-and-auditing.

- A read, change, delete, or denied attempt on a sensitive record that leaves no audit record.
- An audit record without who, action, record, time, or outcome.
- An audit trail kept in the console, the log, or the record it describes.
- A log line that holds a name, a birth date, record content, or free-text input.
- No decision or test for a failed audit write.

## hostile-user

Run razorback:hostile-user-testing on the scope, in a scratch copy. Return the breaks with their commands. Keep the tests in the scratch copy and give their text; the lead decides what enters the repo.

## performance

Give a number or a count for each finding (razorback:diagnosing-performance). Without one, label the finding "suspected".

Running code:
- Work that grows with the data: a query or a full copy inside a loop, a scan of every record for one record.
- Input, memory, or a queue with no bound; a call with no timeout.
- Work repeated on each request that could happen once.

Tests:
- Run the suite once with per-test times. Report the wall time and the slowest tests.
- Fixed sleeps, real timers, real network or database calls in unit tests, a build inside a test.
- Setup done for each test that one file or one fixture could share.
- New tests in the scope that add more than about a second each.
- Project rules that force a full run for each change or each commit, and steps that run the same scope twice on an unchanged tree without a stated change in conditions or a diagnostic hypothesis.

The fix for a slow suite belongs to razorback:refactoring-test-suites.

## test-quality

- For each rule the scope changes, plant a bug in a scratch copy and run the focused tests. Report each bug that no test catches. When the repo has a mutation tool, run it on the changed files only.
- Tests that assert only a status code or that the code ran.
- Tests that assert on their own mocks.
- Missing cases: the denial, the boundary, the failure path.
- Tests that depend on run order or on shared state.
- A fixed bug with no regression test.

## maintainability

Review for a person who must maintain this code with no agent to help. The principle names are in razorback:architecture-quality's `design-principles.md`.

- Can a new person build, run, and test it from the README, with one command each?
- Does each name say what the thing does? Can a reader follow one request from entry to storage without a guide?
- Does a module have more than one reason to change? Does one rule live in more than one place?
- Layers, options, or abstractions with a single user: built for a need that does not exist yet.
- Error paths a reader cannot follow: swallowed errors, a catch that hides the cause.
- Decisions with no record: a non-obvious choice with no ADR or note.
- Operations: where are the logs and the audit trail, how is the app deployed, and what does a person do when it is down?
