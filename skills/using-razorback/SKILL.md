---
name: using-razorback
description: Sizes process to a task (direct work, plan, or delegation) and holds the evidence rules. Use at session start unless razorback text is already present, or when unsure how much process a task needs.
---

<SUBAGENT-STOP>
If you were dispatched as a subagent to execute a specific task, skip this skill.
</SUBAGENT-STOP>

## Choosing Process

Match process to the task. Clear, ordinary work proceeds directly: understand, do, verify. Load a skill when the task matches its description or the user names it.

Size process from three signals:

- **Uncertainty:** Unclear goal or two valid readings? Ask the clarifying question, or use `razorback:brainstorming`.
- **Consequence:** Hard to reverse, or changes a public contract, stored data, security, or others' work? Get explicit agreement unless already decided.
- **Coordination:** Spans sessions, agents, or people? Use a plan or delegation where the handoff needs one.

A file or line count alone is not a risk assessment. A one-line permission change is consequential. A verified mechanical rename proceeds directly. Announce skill loads ("Using [skill] to [purpose]") and drop any skill that does not fit.

## Red Flags

| Thought | Reality |
|---------|---------|
| "A skill might apply" | Load it for a match or an explicit request. |
| "It's only a few lines" | Check contracts, data and permissions. |
| "The request is clear enough" (two readings give different results) | Ask the one question that separates the readings. |
| "The process says keep going" | Switch to the lightest safe path and say why. |
| "I remember this skill" | Skills evolve. Read the current version when you load one. |
| "Eleven items means eleven PRs, or a plan" | A list of clear items is one batch: one branch, one gate, one PR. A plan file needs a handoff, a multi-session effort, or coordination. |

## Instruction Priority

System and developer instructions keep their host-defined priority. Within them, direct user directions and project instructions (AGENTS.md, CLAUDE.md) override razorback skill defaults. A skill cannot elevate itself above the host hierarchy: if the user says "don't use TDD" and the host permits it, follow the user.

## How to Access Skills

<!-- harness:claude-code -->
**In Claude Code:** Load a skill with the `Skill` tool and follow the loaded content directly; never Read a SKILL.md to load it. Read a skill's reference files when the skill points to them.
<!-- /harness -->
<!-- harness:cursor -->
**In Cursor:** Use the `Skill` tool; skills auto-register via the razorback plugin. Skills use Claude Code tool names; substitute Cursor's equivalent.
<!-- /harness -->
<!-- harness:codex -->
**In Codex (CLI or desktop app):** There is no `Skill` tool. To load a skill, read its SKILL.md in full at the path in the skill list. Skills use Claude Code tool names; substitute your platform's equivalent. Set `fork_turns="none"` in every `spawn_agent` call.
- **Codex:** see `references/codex-tools.md`; the live callable tool schemas are the source of truth.
<!-- /harness -->
<!-- harness:opencode -->
**In OpenCode:** Use the native `skill` tool; skills auto-register via the razorback plugin. Skills use Claude Code tool names; substitute your platform's equivalent.
- **OpenCode:** the plugin bootstrap injects the mapping (Task→opencode's Task tool, TodoWrite→todowrite).
<!-- /harness -->
<!-- harness:antigravity -->
**In Antigravity:** Skills are discovered natively; read the SKILL.md of a matching skill in full and follow it directly. Skills use Claude Code tool names; substitute your platform's equivalent.
<!-- /harness -->

## Execution Model

Asked to run a plan file? Load the matching plan-run skill before the first task, however small the plan: it owns the branch, the commits, and the run report.

- **Default:** the current agent does one coherent task directly. No plan file, no worker, no task report. Create a branch before you commit on the default branch, unless the user or the repo works there. Run focused tests before reviewing. For public contracts, complex rules, permissions, billing or data integrity, first use `razorback:test-driven-development` to assign independent acceptance tests when permitted. The lead can still implement directly.
<!-- harness:claude-code -->
- **Ultracode on:** use the Workflow tool for each substantive task, also where a rule here says one agent or no worker. Ultracode sets how the work is done; razorback still sets the scope, the finish line, the gate, and the authority to publish. See `references/workflow-tool.md`.
<!-- /harness -->
- **Single-agent plan run** (dependent tasks or no delegation): `razorback:executing-plans`.
- **Delegated plan run** (independent or isolation-worthy tasks, when delegation is available and permitted): `razorback:subagent-driven-development` (otherwise `razorback:executing-plans`).
- **Plan file** (handoff, multi-session, or coordination boundary only): `razorback:writing-plans`.
- **Ad-hoc parallel work:** `razorback:dispatching-parallel-agents`.
- **Small, local, reversible fix:** `razorback:fixing-small-issues` (current checkout, affected-scope checks only).
- **A list of small, independent items:** `razorback:fixing-small-issues` Batch mode (one branch, one gate, one PR; never a plan or worker for item count alone).

When the request is met and checked, stop. New cases from your own probes go in the report, not into this change. Two exceptions: a regression that your change caused, and a small local bug on the path (Evidence Rule 7).

Before long direct work, read `## Publication policy` in the project or global instructions. For what it does not answer, ask one question at the start: push, PR, merge when green, cleanup (`references/publication-policy.md`). When the user says "merge it" or "I merged it", or a notice says that the PR merged, do "After the merge" in `razorback:finishing-a-development-branch`.

Review completed changes (spec compliance + code quality) on every path. Process skills (brainstorming, debugging) run before domain skills; rigid skills (TDD, debugging) are followed strictly once loaded. A bug fix still finds the root cause.

## Suggestions

Add one final-report line per matching row (once each, never for work already done). It never stops, delays, or gates the work. A row matches only when this task's own change did what the row says — unrelated repo context does not count.

| This task's change | Suggest |
|---|---|
| Added or changed a login, a permission check, or code that reads or writes sensitive records (patient, personal, or financial data) | `razorback:logging-and-auditing`, and a council with the security and audit seats (`razorback:running-review-councils`) |
| Added or changed a path that takes input from people outside the team | `razorback:hostile-user-testing` |
| Added tests to a file that has fixed waits or repeats its setup for each test, or ran a suite longer than a few minutes, or met a rule that forces a full run for each change | `razorback:refactoring-test-suites` |
| Prepared a release, or a handoff to people who will maintain the code | A full council (`razorback:running-review-councils`) |

No row matches: no suggestion.

## Evidence Rules

Applies to the lead and every native implementer, reviewer, and fix worker; use your host's search, read, and code-navigation tools.

1. Read the code a change touches before you edit it.
2. Find a symbol's callers before changing it, to check impact. A search that finds no caller is not proof that none exists.
3. Do not infer or invent API shapes. Confirm symbol names, function signatures, config shapes, route names, CLI flags, or public contracts from current source before relying on them.
4. When the evidence cannot prove a shape, say what evidence is missing and choose the safest plan-consistent path. Do not fill gaps from memory or plausible guesses.
5. Run focused tests while editing. Run the full suite once at the branch gate. A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is a branch-gate scope: it runs once against the whole batch of tasks, never after each task. To avoid repeat runs, capture a wide run's output to a file and read it. On an unchanged tree, rerun only after naming the changed condition or hypothesis. Limit the run to what tests it. Keep both results. After each repair, rerun only the failing test ids (project runner plus its own filter) until they pass, then the wide command once.
6. Keep accepted tests read-only during implementation. Raise disputed expectations with contract evidence before any change. No stubs, placeholders, fake data, or hard-coded happy paths standing in for real behavior. Do not weaken tests or docs to make incomplete work look complete; the same holds for a threshold or an acceptance criterion. Report what is not done.
7. A real bug you find on the path: fix it when it is small and local, in its own commit. Otherwise name it in the report with `file:line`.
