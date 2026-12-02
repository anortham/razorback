---
name: running-review-councils
description: Runs a council (several reviewers, one topic each) over a diff or a subsystem and writes one findings file that a later fix session can work through. Use when the user asks for a council, a panel, a deep or multi-perspective review, a review before a release or a handoff, or an overnight review. Not for the normal review of a finished change (razorback:requesting-code-review), one external reviewer before merge (razorback:pre-merge-review), or two models that check each other (razorback:cross-model-convergence).
---

# Running Review Councils

A **seat** is one reviewer with one topic. The seats find problems, the lead checks each one and writes the findings file, and nobody fixes anything during the council. A council runs on request, never as a gate on ordinary work.

## Core Pattern

Before: a long review in the chat with no file, or 21 findings the lead "did not re-run", or fixes committed and the diff sent to an outside model that nobody named.

After: `docs/reviews/2026-12-01-remove-allergy.md` holds 7 findings. Each has an id, a severity, the evidence the lead checked, a test that proves the fix, and `status: open`. The code is unchanged.

## Steps

1. **Set the scope:** a commit range, or the paths of one subsystem. Not the whole repo unless the user asks.
2. **Choose the seats** from the table by what the scope touches: two to four for a diff. All six only for a release, a handoff, or when the user names them. Record each seat left out and why.
3. **Dispatch each seat** as a fresh session on this host, in parallel (dispatch table: razorback:subagent-driven-development's `references/harness-dispatch.md`). Each prompt carries the scope, the seat's section of [`seats.md`](seats.md), and these rules: change no file in the repo, work in a scratch copy when you must run something, give `file:line` or a command and its output for each finding, report only what matters, and "no findings" is a valid result. When the host cannot delegate, the lead takes the seats one at a time.
4. **Check every finding before you record it** (razorback:receiving-code-review): read the cited lines or run the cited command. Merge duplicates by cause. The lead sets the severity. A finding you could not check goes under Unverified and is not counted.
5. **Write the findings file** at `docs/reviews/YYYY-MM-DD-<scope>.md` from [`findings-template.md`](findings-template.md). A fix that needs a product choice goes under Decisions needed. Tests a seat wrote go beside the findings file, not into the test directory; the fix session moves them.
6. **Stop.** No fixes, no commits of code, no second round. Tell the user the path, the counts by severity, and the decisions needed.

## Seats

| Seat | Enroll when the scope touches |
|---|---|
| security | Input from outside, logins, permissions, secrets, new dependencies |
| audit-and-logging | Sensitive records, or log lines near them |
| hostile-user | Behavior a user can reach; this seat runs the app |
| performance | Loops over data, queries, request paths, tests, or the build |
| test-quality | Tests added or changed, or rules with no test |
| maintainability | New modules or interfaces, or a handoff to people |

## Outside Models

Seats run on this host's model. Send the scope to another provider only when the user names it. Then the policy gate and redaction in razorback:security-review apply, and razorback:managing-review-campaigns sets the call budget.

## Unattended Runs

Overnight, the findings file is the whole result: the chat is gone by morning. Write the file first, then the summary. Findings only. A question for the user becomes a line under Decisions needed, never a stop.

## The Fix Loop

A later session takes the file as its work list: small findings through razorback:fixing-small-issues Batch mode, larger ones through razorback:writing-plans. Each fix starts from the finding's Check as a failing test and ends by setting `status: fixed (<commit>)`. A re-check reads only the listed findings. Repeated rounds follow razorback:managing-review-campaigns.

## It's working if

- The findings file exists at `docs/reviews/`, and each counted finding carries evidence the lead checked.
- The report names the seats used and the seats left out.
- No code changed and nothing left the machine without the user's word.
- A fix session can start from the file alone.
