---
name: requesting-code-review
description: Produces an evidence-backed, read-only code review of local changes, commits, or a subsystem. Use when asked for a code review or when checking completed work.
---

# Requesting Code Review

**Core principle:** During plan execution the lead reviews inline; a reviewer subagent is never dispatched for planned work. Standalone reviewer dispatch exists only for work done outside an approved plan. One exception: with Ultracode on (Claude Code), read-only reviewers in a Workflow do the first read of planned work too, and the lead decides ([`references/workflow-tool.md`](../using-razorback/references/workflow-tool.md)).

## Mode 1: Inline Review (Plan Execution)

After each implementer reports DONE in `razorback:subagent-driven-development` (or on its own work in `razorback:executing-plans`), the lead checks two things:

**Spec compliance:** built what was requested, nothing missing, nothing extra. Use native search and file reads, then compare the changed code to the task requirements line by line.

**Code quality:**
- Read the key modified symbols.
- Search for their callers to verify dependents still work.
- Tests check distinct outcomes. Check protected paths and any approved corrections. For permissions, billing or data integrity, verify a named test caught a planted bug, or failed on the original bug, for each changed rule and passed on clean code.
- Reject the report if it relies on symbol names, function signatures, config shapes, route names, CLI flags, or public contracts without API-shape evidence from current source.
- Compare the diff against the approved architecture, not just the symptom. When repeated findings show the same structural issue, route it through `razorback:architecture-quality` Candidate Mode instead of looping patches.

**If issues found:** route the fix back through the harness-native follow-up path (resume the implementer where possible, else dispatch a fresh one with fix context). Review cap: 3 iterations. The canonical three-way cap contract is in `razorback:subagent-driven-development` Step 3 ("Cap adjudication").

## Mode 2: Standalone Review (Ad-Hoc / Baseline)

Standalone review is for ad-hoc or baseline review: when stuck, before a refactor, or when the user asks for a separate review of ad-hoc work. Planned pre-merge external review uses `razorback:pre-merge-review`, which owns the chosen-reviewer, classification, fix, and report flow. A standalone external CLI second opinion stays in its provider skill (`razorback:codex-cli` or `razorback:claude-cli`) under the redaction and policy gate below; do not force it through a plan or clean-HEAD gate.

Restricted external reviewers in a planned pre-merge review get the lead's sanitized source-backed evidence and report missing evidence without MCP.

**1. Select the scope from the request.** Run the matching commands from the repository root. Combine scopes when requested. For a review alone, work read-only. Leave the source, index and branch unchanged. Report findings in chat. Do not fix, commit, or publish without a request for that work.

### Whole project

For "review this project" or a baseline review, inspect the current project directly, even on a clean default branch. For a subsystem, follow its dependencies and callers across the boundary.

```bash
git ls-files --cached --others --exclude-standard
git --no-optional-locks status --short --untracked-files=all
```

Map entry points, configuration, docs, tests and release artifacts. Trace real user tasks through the code. Check failure paths and compare shipped behavior with the documented contract. Use isolated copies for checks that write files. Report the areas you inspected and any coverage gaps. Skip dispatch and go straight to step 4 unless the user requested a separate reviewer.

### Local changes

Inspect each layer separately. A staged change can cancel an unstaged one.

```bash
git diff --cached --stat --
git diff --stat --
git ls-files --others --exclude-standard
```

Read new files directly. Inspect affected paths with `git diff --cached -- <path>` and `git diff -- <path>`. Check for deleted files and renamed paths.

### Committed changes

Set `BASE` and `HEAD_REF` to the requested endpoints. For a branch review, use its merge base with the actual target and its tip. For a single commit, use its parent and that commit. For a root commit, use `git diff-tree --root --stat -r <commit>`.

```bash
BASE_SHA=$(git rev-parse --verify --end-of-options "${BASE}^{commit}") || exit 1
HEAD_SHA=$(git rev-parse --verify --end-of-options "${HEAD_REF}^{commit}") || exit 1
if git diff --quiet "$BASE_SHA" "$HEAD_SHA" --; then
  echo "No committed changes between the selected revisions" >&2
  exit 1
fi
git diff --stat "$BASE_SHA" "$HEAD_SHA" --
```

Read files at the selected revision with `git show <head>:<path>`. If the range is empty, check the requested scope again. Report an empty range explicitly. Never infer a clean review from it.

### Review and report

Use the [review checklist](code-reviewer.md) directly when delegation is unavailable or disallowed. Go to step 4.

**2. Fill and redact the payload.** Fill [`code-reviewer.md`](code-reviewer.md) (placeholders `{WHAT_WAS_IMPLEMENTED}`, `{PLAN_OR_REQUIREMENTS}`, `{REVIEW_SCOPE}`, `{DESCRIPTION}`). Include the selected scope, paths, commands and resolved revisions when applicable. Put protected test paths and fault-check evidence in `{DESCRIPTION}`, or say that there are none. Write the completed dispatch message to `PAYLOAD_FILE`, and dispatch only `REDACTED_PAYLOAD_FILE`. The harness-native `spawn_agent` or `Task` call receives its contents; never interpolate the unredacted template, diff, or description. `SKILL_DIR` is this skill's own directory, the base directory the host names when it loads the skill; set it in the same shell command.

```bash
REDACTED_PAYLOAD_FILE=$(mktemp)
if ! "$SKILL_DIR/../security-review/scripts/redact-outbound" < "$PAYLOAD_FILE" > "$REDACTED_PAYLOAD_FILE"; then
  rm -f -- "$PAYLOAD_FILE" "$REDACTED_PAYLOAD_FILE"
  echo "outbound redaction failed" >&2
  exit 1
fi
```

**3. Dispatch the reviewer** with the redacted payload:

| Harness | How to invoke |
|---------|---------------|
| Claude Code / Cursor | Dispatch the `razorback:code-reviewer` plugin agent with the redacted payload as its prompt |
| Codex | `spawn_agent(task_name="code-review", message=<two-file message>, fork_turns="none")` |
| OpenCode | `Task` tool with `general` subagent (two-file message) |

**Isolated context:** the reviewer sees the redacted payload and the repository, never this conversation. If the host cannot exclude the conversation, review inline.

**Two-file message (Codex / OpenCode):** concatenate the body of the plugin's `agents/code-reviewer.md` (at `$SKILL_DIR/../../agents/code-reviewer.md`, frontmatter stripped) and the filled template, redact the result as in step 2, and send that as the subagent's task message.

**Policy gate:** before any dispatch sends the diff to an external CLI, apply the external-model policy check (**REQUIRED SUB-SKILL:** razorback:security-review) with that CLI's provider. No policy block → proceed and add the loud morning-report note. Denied provider → refuse and name an allowed alternative; on an autonomous run where the user chose it, stop per blocker taxonomy #4.

**4. Verify and report.** Check each finding against source. Give the severity, file and line, trigger, impact and proposed fix. Separate improvements from defects. State which checks ran. For a review-only request, stop here. For requested fixes, use `razorback:receiving-code-review` to check feedback before editing.

## When to Request Review

- After each task during plan execution: inline by the lead (Mode 1); never a reviewer subagent, except in an Ultracode Workflow.
- After ad-hoc work with no plan: the current agent checks its own diff with the Mode 1 list. Standalone (Mode 2) only when the user asks for it. Planned work goes to `razorback:pre-merge-review`.
- Optional Mode 2 (ad-hoc only): when stuck, or for a baseline before a refactor.

Plan execution has no standalone dispatch and no per-batch review stops: execute all tasks → optional `razorback:pre-merge-review` → `razorback:finishing-a-development-branch`.

## Red Flags

**Never:**
- Skip review because "it's simple"
- Ignore Critical issues
- Proceed with unfixed Important issues
- Argue with valid technical feedback

**If reviewer wrong:** push back with technical reasoning, show code/tests that prove it works, request clarification.

## It's working if

- Plan-execution reviews happened inline by the lead; no reviewer subagent was dispatched for planned work, except in an Ultracode Workflow.
- Every standalone dispatch sent only the redacted payload.
- Findings were routed through razorback:receiving-code-review, never implemented blind.
