# Fix Dispatch Prompt Template

Routes one verified external-review finding into the harness-native fix flow: a fresh implementer worker when delegation exists, the same sections as an inline checklist otherwise. One dispatch per finding by default; see the same-file edge case below.

## Template

```
Fresh implementer dispatch (delegation available):
  description: "Fix review finding: [short finding title]"
  prompt: |
    You are fixing a single verified finding from an external pre-merge code review.

    ## Finding

    [FULL finding text from the reviewer output — title, severity, body, recommendation. Paste verbatim; do not summarize.]

    ## Location

    File: [path/to/file.ext]
    Lines: [line_start]-[line_end]

    ## Symbol target

    [The symbol or code region this finding touches, plus one short note if public API impact matters. No raw inspect/trace output; inspect current source before editing.]

    ## Plan context

    [Two sentences on what the plan was doing in this area.]

    ## Scope boundary (critical)

    [Protected acceptance tests, fixtures and helpers, or none]
    Preserve these checks. Refer any disputed expectation to the lead with contract evidence.
    Use razorback:test-driven-development for changes, including high-risk fault checks.
    Fix ONLY this finding. Do not refactor, expand scope, or improve nearby code.
    If the fix reveals an unrelated issue, note it in your report and stop.

    If the fix requires a structural change the finding does not spell out (a
    new helper, a signature change with other callers), report BLOCKED with a
    short description and do not apply the fix. The lead will reclassify.

    ## Orientation (REQUIRED before coding)

    1. Read the symbol the finding touches and the file you will edit.
    2. Find the tests that cover the symbol.
    3. Search for every caller if your fix changes caller-visible behavior.

    Do not infer or invent API shapes: confirm symbol names, function
    signatures, config shapes, route names, CLI flags, and public contracts from
    current source before relying on them. If the evidence cannot prove the shape,
    say what is missing instead of guessing.

    ## Your job

    1. Use the covering test or add a case for an uncovered risk, and see it fail for the
       reason in the finding (real-bug findings; skip when a test is not
       meaningful for a real-improvement). Do not weaken an existing test.
    2. Apply the minimum change that resolves the finding. Iterate on that
       test alone through the runner's own filter until it passes.
    3. Then run the assigned verification scope from the plan once:

       ```
       [scope label and concrete command from the plan's Verification Strategy]
       ```

       It must pass before you commit. Do not run broader scopes unassigned.

    4. Commit mode: [serial-worker-commit | parallel-lead-commit]. Lead: always choose
       parallel-lead-commit when a separate author wrote the test, even for one worker.
       serial-worker-commit: stage only your files and commit as
       `fix(review): <finding short title>`, one commit per finding.
       parallel-lead-commit: do not run `git add` or `git commit`; the lead does.

    ## Report format (required)

    Plain text, not JSON:

    **Status:** DONE | BLOCKED

    - What you changed (file:line references)
    - The covering test's failing run before the fix: command and failure message
    - Fault check for each changed permission, billing or data-integrity rule: fault (or the bug fix's red run), command, failed assertion, clean pass; or `not run, owner: lead`
    - Commit SHA (first 7 chars), or `uncommitted` in parallel-lead-commit
    - Verification scope, command, commit SHA, result, and timestamp
    - **API-shape evidence** - the search or file read that confirmed any symbol names, function signatures, config shapes, route names, CLI flags, or public contracts you relied on
    - Observations for the morning report's judgment-calls log

    If BLOCKED: what blocked you and what the lead needs to do (re-dispatch
    with more context, reclassify, or surface to the user).
```

## Edge case: multiple findings on the same file

Never dispatch parallel workers on one file. Either:

- **Serialize** (independent findings): one worker per finding, run sequentially, one commit each.
- **Batch** (coupled findings): one worker, all findings numbered under `## Findings`, each file:line under `## Location`, scope boundary reworded to "Fix ONLY these N findings as a coherent set", single commit `fix(review): address N findings in <file>` listing each title.

Do NOT batch across files; one worker per file at most.

## Why fresh workers

The review runs after implementation ends, so implementer context may be gone, and the implementer who wrote the code is the one most likely to rationalize around a defect in it. A fresh worker reads the finding, reads the code, applies the fix, and leaves.
