---
name: using-razorback
description: Explains how razorback matches process to a task (direct work, a plan, or delegation) and how to load its skills and tools. Use at session start, when deciding how much process a task needs, or when choosing between razorback skills.
---

<SUBAGENT-STOP>
If you were dispatched as a subagent to execute a specific task, skip this skill.
</SUBAGENT-STOP>

## Choosing Process

Match the process to the task. Clear, ordinary work proceeds directly: understand it, do it, verify it. Load a skill when the task matches the skill's description or the user names it.

Choose how much process a task needs from three questions:

- **Uncertainty:** Is it unclear what to build, or could two readings of the request give different results? Ask the question that separates them, or use `razorback:brainstorming`.
- **Consequence:** Is a choice hard to reverse, or does it change a public contract, stored data, security, or other people's work? Give that choice explicit attention and get the user's agreement unless they already made it.
- **Coordination:** Does the work span sessions, agents, or people? Use a plan or delegation where the handoff needs one.

A file or line count alone is not a risk assessment. A one-line change to an auth check is consequential; a wide mechanical rename may not be.

Announce each invocation: "Using [skill] to [purpose]". Drop a skill that turns out to be wrong.

## Red Flags

These thoughts mean the process no longer fits the task:

| Thought | Reality |
|---------|---------|
| "A skill might apply, so I must load it before I answer" | Load a skill when the task matches its description. Clear work proceeds directly. |
| "It's only a few lines, so no design choice is involved" | Size is not risk. A small change to a contract, data, or security gets explicit attention. |
| "The request is clear enough" (two readings give different results) | Ask the one question that separates the readings. |
| "I understood the task, but the process says to keep going" | Once the task is understood, use the lighter path it supports and say so. |
| "I remember this skill" | Skills evolve. Read the current version when you load one. |
| "Eleven items means eleven PRs, or a plan" | A list of clear items is one batch: one branch, one gate, one PR. A plan file needs a handoff, a multi-session effort, or coordination. |

## Instruction Priority

System and developer instructions keep their host-defined priority. Within them, direct user directions and project instructions (AGENTS.md, CLAUDE.md) override razorback skill defaults. A skill cannot elevate itself above the host hierarchy: if the user says "don't use TDD" and the host permits it, follow the user.

## How to Access Skills

<!-- harness:claude-code -->
**In Claude Code:** Load a skill with the `Skill` tool and follow the loaded content directly; never Read a SKILL.md to load it. Read a skill's reference files when the skill points to them.
<!-- /harness -->
<!-- harness:cursor -->
**In Cursor:** Use the `Skill` tool; skills auto-register via the razorback plugin.
<!-- /harness -->
<!-- harness:codex -->
**In Codex (CLI or desktop app):** Skills are discovered natively from `~/.agents/skills/`; follow the SKILL.md directly.
<!-- /harness -->
<!-- harness:opencode -->
**In OpenCode:** Use the native `skill` tool; skills auto-register via the razorback plugin.
<!-- /harness -->

Skills use Claude Code tool names; substitute your platform's equivalent.

<!-- harness:codex -->
- **Codex:** see `references/codex-tools.md`; the live callable tool schemas are the source of truth.
<!-- /harness -->
<!-- harness:opencode -->
- **OpenCode:** the plugin bootstrap injects the mapping (Task→opencode's Task tool, TodoWrite→todowrite).
<!-- /harness -->

## Execution Model

- **Default:** the current agent does one coherent task directly. No plan file, no worker, no task report. Run focused tests for the change before reviewing the result.
- **A written plan the current agent runs** (dependent tasks, no delegation, or single-agent execution selected): `razorback:executing-plans`.
- **Independent tasks, or tasks whose separate context has a clear benefit, and delegation is available and permitted:** `razorback:subagent-driven-development`. If this session cannot delegate, use `razorback:executing-plans`.
- **A plan file** exists only for a handoff, a multi-session effort, or a coordination boundary: `razorback:writing-plans`.
- **Ad-hoc parallel work:** `razorback:dispatching-parallel-agents`.
- **Small, local, reversible fix:** `razorback:fixing-small-issues` — triage, fix on the current checkout, verify the affected scope only. No worktree, no baseline suite.
- **A list of small, independent items:** `razorback:fixing-small-issues` Batch mode — one branch, one gate, one PR; focused checks per item, the full suite once. An item count alone never calls for a plan file or a worker.

The agent reviews its completed changes (spec compliance + code quality) on every path. When a process skill (brainstorming, debugging) applies, it sets HOW and runs before domain skills. Rigid skills (TDD, debugging) are followed exactly once loaded. A bug fix still finds the root cause.

## Suggestions

A suggestion is one line in the final report that names a skill worth a run. It never stops, delays, or gates the work. Give each one once, and never for something the task already did.

A row matches only when this task's own change did what the row says. What the rest of the repo holds does not count: a wording fix in a hospital app gets no suggestion.

| This task's change | Suggest |
|---|---|
| Added or changed a login, a permission check, or code that reads or writes sensitive records (patient, personal, or financial data) | `razorback:logging-and-auditing`, and a council with the security and audit seats (`razorback:running-review-councils`) |
| Added or changed a path that takes input from people outside the team | `razorback:hostile-user-testing` |
| Added tests to a file that has fixed waits or repeats its setup for each test, or ran a suite longer than a few minutes, or met a rule that forces a full run for each change | `razorback:refactoring-test-suites` |
| Prepared a release, or a handoff to people who will maintain the code | A full council (`razorback:running-review-councils`) |

No row matches: no suggestion.

## Evidence Rules

These rules apply to the lead and to every native implementer, reviewer, and fix worker. They name the evidence, not the tool: use the search, file read, and code navigation tools your host provides.

1. Read the code a change touches before you edit it.
2. Find a symbol's callers before changing it, to check impact. A search that finds no caller is not proof that none exists.
3. Do not infer or invent API shapes. Confirm symbol names, function signatures, config shapes, route names, CLI flags, or public contracts from current source before relying on them.
4. When the evidence cannot prove a shape, say what evidence is missing and choose the safest plan-consistent path. Do not fill gaps from memory or plausible guesses.
5. Scope test runs: inner loop runs single tests or the focused group covering the change; the full suite runs once at the branch gate. A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is a branch-gate scope: it runs once against the whole batch of tasks, never after each task. Do not rerun any scope on an unchanged tree: capture a wide run's output to a file and read that. After a wide run fails, rerun only the failing test ids (project runner plus its own filter) until they pass, then the wide command once.
