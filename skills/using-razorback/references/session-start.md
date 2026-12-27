Do clear, ordinary work directly: understand, do, verify. User and project instructions override skills. When you are unsure how much process a task needs, load `razorback:using-razorback`.

<!-- harness:claude-code -->
Load a razorback skill with the `Skill` tool when the task matches its description or the user names it.

## Ultracode

When Ultracode is on, use the Workflow tool to delegate. Ultracode sets how the work is done; the request sets what is done. "Exhaustive" means deeper checks, not new cases. Write the finish line in one sentence before the first workflow. Subagent and reviewer rules, one full gate at the branch end, review-round caps, and push, merge, and release authority still apply. Read `references/workflow-tool.md` in `razorback:using-razorback`.
<!-- /harness -->
<!-- harness:codex -->
## Skills in Codex

There is no `Skill` tool. To load a skill, read its `SKILL.md` in full at the path in the skill list. The list can hide descriptions, so use these triggers:

- Bug, error, or failing test -> `razorback:systematic-debugging`
- New behavior or a bug fix in code -> `razorback:test-driven-development`
- Small fix, or a list of them -> `razorback:fixing-small-issues`
- Unclear or consequential request -> `razorback:brainstorming`
- Work for a handoff or several sessions -> `razorback:writing-plans`
- 2+ unrelated tasks at once -> `razorback:dispatching-parallel-agents`
- Isolated feature work -> `razorback:using-git-worktrees`
- Request for a code review -> `razorback:requesting-code-review`
- Review comments to act on -> `razorback:receiving-code-review`
- Slow code -> `razorback:diagnosing-performance`
- New or changed library API -> `razorback:grounding-in-current-docs`
- Before you say "done" -> `razorback:verification-before-completion`
- Push, PR, merge, or cleanup -> `razorback:finishing-a-development-branch`

## Agents and waits in Codex

- Set `fork_turns="none"` in every `spawn_agent` call. Put the needed facts and file paths in the message. The default copies this whole conversation. Use a small number only when recent turns matter.
- To wait for a running command, send one empty `write_stdin` with a long `yield_time_ms` (300000). Do not send short polls.
<!-- /harness -->

## Process

- Create a branch before you commit on the default branch, unless the user or the repo works there.
- When two readings of a request give different results, ask the one question that separates them.
- Get agreement before a change that is hard to reverse, or that changes a public contract, stored data, security, or others' work, unless it is already decided.
- A list of small, clear items is one batch: one branch, one gate, one PR. Write a plan file only for a handoff, a multi-session effort, or coordination.
- Before long direct work, find `## Publication policy` in the project or global instructions. If absent, ask once: push, PR, merge when green, cleanup?
- Before you run a plan file, load `razorback:subagent-driven-development` (independent tasks, delegation permitted) or `razorback:executing-plans`.
- Review the completed change against the request, then for code quality.
- When the request is met and checked, stop. New cases from your own probes go in the report, not into this change. Still fix what your change broke.
- On "merge it", "I merged it", or a notice of a merged PR, do "After the merge" in `razorback:finishing-a-development-branch`.

## Evidence

- Read the code a change touches before you edit it. Find a symbol's callers before changing it. A search that finds no caller is not proof that none exists.
- Do not infer or invent API shapes. Confirm them from current source. When the evidence is missing, say so and choose the safest plan-consistent path.
- Run focused tests while editing, and the full suite once at the branch gate. A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is a branch-gate scope: it runs once against the whole batch of tasks, never after each task.
- To avoid repeat runs, capture a wide run's output to a file and read it. After each repair, rerun only the failing test ids until they pass, then the wide command once. On an unchanged tree, rerun only after naming the changed condition or hypothesis. Limit the run to what tests it. Keep both results.
- No stubs, placeholders, fake data, or hard-coded happy paths standing in for real behavior. Do not weaken tests or docs to make incomplete work look complete. Report what is not done.
- Fix a small, local bug you find on the path in its own commit. Report any other with `file:line`.

## Suggestions

When this task's own change matches a row, name the skill in one line of the final report. It never delays the work.

- Login, permissions, or sensitive records: `razorback:logging-and-auditing`, and a security and audit council (`razorback:running-review-councils`)
- Input from people outside the team: `razorback:hostile-user-testing`
- Slow or repetitive tests: `razorback:refactoring-test-suites`
- A release or a maintainer handoff: `razorback:running-review-councils`
