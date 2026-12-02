---
name: logging-and-auditing
description: Sets what an app records about who did what (the audit trail) and what its logs must never hold, with tests that prove both. Use when a change reads or changes sensitive records (patient, personal, or financial data), adds or changes a login or a permission check, adds log lines near such data, or when the user asks "who did this", asks for an audit trail, or asks for a logging review. Not for secrets scans or dependency audits (razorback:security-review).
---

# Logging and Auditing

An app keeps two records with different jobs. The **audit trail** answers "who did what to which record, when, and did it succeed"; it is business data and it must last. The **operational log** helps find a fault; it can be thrown away. Keep them apart: an audit event printed to the console is a log line, and a log line that holds a patient's name is a leak.

## Core Pattern

Before: `console.log("allergies for Maria Alvarez (1961-02-14) now latex")`, or a `removedBy` field on the patient record, written by the one new route.

After: an `audit()` call on every route that reaches the record, to an append-only store: `{at, who: "n-ortiz", action: "allergy.remove", record: "patient/p-1001", outcome: "ok", requestId}`. The log line holds ids only. A wrong-ward attempt writes the same event with `outcome: "denied"`.

## The Audit Trail

| Rule | Detail |
|---|---|
| Fields | When (server time, UTC), who, action, record type and id, outcome (`ok`, `denied`, `rejected`, `failed`), request id. For a change: which fields changed. |
| Events | Every read, create, change, and delete of a sensitive record. Every denied or rejected attempt. Login, failed login, logout. Role and permission changes. Export and print. |
| Every route | Audit each path that reaches the record, the old routes too, not only the one this change adds. |
| Store | Its own append-only store that survives a restart; a list in memory is not a store. Not the console, not the operational log, not a field on the record it describes. The app has no path that updates or deletes an audit record. |
| Write failure | Decide it and test it. Default for a change to a sensitive record: no audit record, no change. |
| Values | Ids, not names. Old and new values only when the store has the same access control as the data; otherwise field names. |
| Who | The authenticated identity. When the identity is only claimed (a header, a form field), the report says so. |

## The Operational Log

- Never a name, a birth date, record content, free-text input, a secret, or a token. Ids only.
- One structured line per event (JSON), so input with a newline cannot forge a line.
- One request id on every line, the same id as in the audit event.
- `error` means a person must act. Expected rejections are `info` or `warn`.

## Tests

- One test per audited action reads the audit store and checks who, action, record, and outcome.
- One test for a denied attempt.
- One test captures the log output for a seeded, distinctive name and asserts the name does not occur.
- One test makes the audit write fail and asserts the change did not happen.

## What the Project Decides

The regulation, the retention period, who may read the audit trail, and where the store lives are the project's decisions. Read the project instructions for them; an optional block states them:

```markdown
## Risk profile
Sensitive data: patient records
Audit trail: required
Rules: HIPAA, hospital policy IS-12
```

An answer the project does not give goes in the report as an open question. Do not invent a retention period or a regulation, and do not stop the work for one.

## It's working if

- Each sensitive read, change, and denial leaves an audit record that names who, what, which record, when, and the outcome.
- The audit store is separate from the logs and from the data, and a test reads it.
- A test proves that the logs hold no sensitive value.
- The report lists the open project decisions.
