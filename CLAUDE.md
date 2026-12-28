# Razorback — Project Instructions

Razorback is a skill set for Claude Code, Codex CLI / ChatGPT desktop app, OpenCode, and Antigravity that diverged from [Superpowers](https://github.com/obra/superpowers). It matches process to each task: clear, ordinary work proceeds directly in the current agent, and planning or delegation is used when a task benefits from it. Goldfish MCP is optional memory. A written plan runs through `executing-plans`, or through `subagent-driven-development` when its tasks are independent or benefit from a separate context.

## External model policy
Allowed providers: anthropic, openai, xai, google
Reviewer choices permitted: codex, claude

**Harness tiers.** Plugin-tier hosts (Claude Code, Codex CLI / ChatGPT desktop app, OpenCode) get a manifest, bootstrap, and full skill set. Antigravity is plugin-tier through `agy plugin import` or its native skill discovery, with no manifest of its own. Cursor is **frozen** — its existing plugin support is documented as-is and receives no new work. Copilot CLI is **instruction-tier**: it gets the instruction-tier ruleset via `.github/copilot-instructions.md` and nothing else. Cline, Kiro, Windsurf, and Cursor rules get the same ruleset from their synced host copies. See `docs/adding-a-harness.md` for the tier vocabulary and the per-tier file checklist.

## Project Structure

```
.claude-plugin/plugin.json        — Claude Code plugin manifest
.claude-plugin/marketplace.json   — Marketplace listing (Claude Code reads this)
.codex-plugin/plugin.json         — Codex plugin manifest
.agents/plugins/marketplace.json  — Repo-scoped Codex plugin marketplace entry
.cursor-plugin/plugin.json        — Cursor plugin manifest (frozen harness)
skills/*/SKILL.md                  — Skill definitions (frontmatter + markdown body)
agents/*.md                        — Agent definitions (Claude Code / Cursor)
hooks/hooks.json                   — Claude Code hook configuration (SessionStart + SubagentStart)
hooks/hooks-cursor.json            — Cursor hook configuration (sessionStart, camelCase)
hooks/session-start                — Polyglot bash script injecting the session text
hooks/subagent-start               — SubagentStart script injecting the subagent ruleset into subagents (Claude Code)
hooks/run-hook.cmd                 — Cross-platform polyglot wrapper (bash/cmd)
.opencode/plugins/razorback.js     — OpenCode plugin (config hook + messages.transform)
.opencode/INSTALL.md               — OpenCode install instructions
.codex/INSTALL.md                  — Codex install instructions
scripts/bump-version.sh            — Version sync across manifests
scripts/check-rule-copies.mjs      — Read-only verifier (exits 1 on drift) for instruction-tier host copies and rule invariants
scripts/package-codex-plugin.sh    — Builds the Codex plugin package
scripts/run-tests.mjs              — Cross-platform test runner selecting Git Bash on Windows (`npm test`)
scripts/toolkit-doctor.mjs         — Read-only check of the installed toolkit (`npm run doctor`); `--home` adds the Codex and Antigravity registration checks
scripts/sync-antigravity-skills.mjs — Links new skills into Antigravity and removes dead razorback links (`npm run sync:antigravity`)
scripts/run-toolkit-integration.mjs — Runs razorback against a real Goldfish server in isolation (`npm run test:integration`)
scripts/workflow-eval.mjs          — Prepares and grades workflow decision scenarios (see docs/workflow-evaluation.md)
.clinerules/, .cursor/rules/, .kiro/steering/, .windsurf/rules/, .github/copilot-instructions.md — Host copies of the instruction-tier ruleset (synced, test-guarded)
tests/*.test.mjs                   — Repo guard tests (`npm test`)
tests/helpers/                     — Shared test setup: repo reads, section extraction, temp git repos, hook harness
tests/fixtures/workflow-eval/      — Scenarios and expectations for scripts/workflow-eval.mjs
.github/workflows/test.yml         — CI: runs npm test on Linux and Windows
.version-bump.json                 — Config for bump-version.sh (file list + audit excludes)
index.js                           — OpenCode package entry point (stub)
assets/                            — Plugin icons
docs/adding-a-harness.md            — Tier vocabulary + file checklist for adding a harness
docs/workflow-evaluation.md         — How to run and read the workflow decision evaluation
TODO.md                             — Local backlog; the live queue is in Linear
docs/site/                          — GitHub Pages landing site (deployed by .github/workflows/pages.yml; tests/site-content.test.mjs fails when a skill is added or removed without updating it)
docs/plans/                         — Historical design and implementation plans
docs/specs/                         — Design specifications
```

## Harness split

| Harness | Tier | Harness-specific files | Bootstrap mechanism |
|---------|------|------------------------|---------------------|
| Claude Code | plugin | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `agents/`, `hooks/hooks.json`, `hooks/session-start`, `hooks/subagent-start`, `hooks/run-hook.cmd` | `SessionStart` hook injects the short session text (`skills/using-razorback/references/session-start.md`) as `hookSpecificOutput.additionalContext`; `SubagentStart` hook injects the subagent ruleset into dispatched subagents |
| Codex CLI / ChatGPT desktop app | plugin | `.codex-plugin/plugin.json`, `.agents/plugins/marketplace.json`, `.codex/INSTALL.md`, `skills/using-razorback/references/codex-tools.md` | Preferred: install the Codex plugin from the repo-scoped marketplace entry. Fallback: local clone plus `~/.agents/skills/razorback/` symlink. Native skill discovery loads the installed skills at startup. The plugin's `SessionStart` hook injects the short session text with its Codex block. |
| OpenCode | plugin | `.opencode/plugins/razorback.js`, `AGENTS.md` symlink, `package.json`, `index.js` | Plugin's `config` hook registers skills path; `experimental.chat.messages.transform` injects bootstrap into first user message |
| Antigravity (agy CLI / IDE) | plugin | none: `agy plugin import` reads the repo's `skills/`, `agents/`, and `hooks/` | No injected text: native skill discovery lists the skills. `agy plugin import` stages skills, agents, and hooks into `~/.gemini/config` (the converted `SessionStart` hook prints `{}`); alternatively, skills linked into `~/.gemini/config/skills/` or `.agents/skills/` load through native skill discovery |
| Cursor (frozen) | plugin | `.cursor-plugin/plugin.json`, `hooks/hooks-cursor.json` (reuses `hooks/session-start`) | `sessionStart` hook injects `using-razorback` as `additional_context` (snake_case) |
| Copilot CLI | instruction | `.github/copilot-instructions.md` (a synced host copy of the instruction-tier ruleset) | Copilot reads `.github/copilot-instructions.md` natively — no manifest, no hook, no skill loading |
| Cline, Kiro, Windsurf, Cursor rules | instruction | `.clinerules/razorback.md`, `.kiro/steering/razorback.md`, `.windsurf/rules/razorback.md`, `.cursor/rules/razorback.mdc` (synced host copies) | The user copies the file into their repo; the host reads it natively |

The ChatGPT desktop app was rebranded from Codex; both share the Codex plugin path above. Cursor is frozen: its support is documented as-is and gets no new work.

**Shared across all plugin-tier harnesses:** `skills/`, `CLAUDE.md` (symlinked as `AGENTS.md`), `docs/`, `scripts/bump-version.sh`, `.version-bump.json`.

## Key Conventions

### Skill Files
- Each skill lives in `skills/<skill-name>/SKILL.md`
- YAML frontmatter: `name` and `description` fields are required
- Every session pays for each `description` and for the session text; `tests/session-context-budget.test.mjs` holds the size limits
- Body is the skill content — loaded and presented to the AI when invoked
- Skills reference other skills with `razorback:<skill-name>` syntax
- Supporting files (prompts, examples) live alongside SKILL.md in the same directory
- Tool-name mappings for non-Claude-Code harnesses live in `skills/using-razorback/references/codex-tools.md` (OpenCode's mapping is injected by its plugin bootstrap)

### Agent Files
- Live in `agents/<agent-name>.md`
- YAML frontmatter: `name`, `description`, `model` fields
- Body is the system prompt for the agent
- Discoverable as named plugin agents on Claude Code and Cursor. On Codex / OpenCode, agents are dispatched via inline-prompt concatenation (see `skills/requesting-code-review/SKILL.md` Mode 2 for the pattern).

### Hooks
- `hooks.json` defines Claude Code hook triggers (SessionStart + SubagentStart); `hooks-cursor.json` defines Cursor's (camelCase schema).
- Each `hooks.json` entry also has `commandWindows`, a PowerShell command line for Codex on Windows.
- Hook scripts are extensionless bash files for cross-platform compatibility.
- `run-hook.cmd` is a polyglot that works as both a cmd.exe batch file and bash script. On Windows without Git Bash, it emits a stderr warning and exits 0 (plugin still loads, bootstrap disabled).
- `hooks/session-start` detects the harness from env vars, in this order: `CURSOR_PLUGIN_ROOT` (Cursor), `PLUGIN_ROOT` equal to `CLAUDE_PLUGIN_ROOT` (Codex), `CLAUDE_PLUGIN_ROOT` (Claude Code), `ANTIGRAVITY_CONVERSATION_ID` (Antigravity). It emits the JSON shape that harness expects (`{}` for Antigravity, which gets no text); unknown platforms fall back to the SDK-standard top-level `additionalContext`.
- `hooks/subagent-start` (Claude Code only) injects the compact subagent ruleset (evidence rules, test scope, worktree report) into every dispatched subagent — subagents skip `using-razorback` by design, so this hook is what gives them the evidence floor.

### Tests
- `npm test` runs the guard suite in `tests/*.test.mjs` (also run by CI via `.github/workflows/test.yml`, on Linux and on Windows under Git Bash).
- Shared setup lives in `tests/helpers/`. Use `read`, `section`, and `initRepository` from there; do not define a local copy.
- A rule phrase that the four rule sources must carry belongs in `INVARIANTS` in `scripts/check-rule-copies.mjs`, not in a second test.
- `scripts/check-rule-copies.mjs` (exercised by `tests/rule-copies.test.mjs`) is a read-only verifier (exits 1 on drift) that checks the instruction-tier ruleset stays byte-identical across its host copies (`.clinerules/`, `.cursor/rules/`, `.kiro/steering/`, `.windsurf/rules/`, `.github/copilot-instructions.md`) and that load-bearing invariants survive in `using-razorback` SKILL.md, `subagent-rules.md`, and `session-start.md`.
- The architecture-quality checklist duplication across skills is intentional and test-guarded — do not dedupe it.

## Evidence Rules Pattern

Razorback names the evidence a step needs, not the tool that gathers it. The evidence rules apply to the lead and every native implementer, reviewer, and fix worker: read the code a change touches, find callers before changing a symbol, and prove API shapes from current source. The agent uses the search, file read, and code navigation tools its host provides. Do not name a code index product or its tool calls in a skill, a prompt, or a rule copy. `tests/workflow-tool-contracts.test.mjs` fails when an active file names the index tool that razorback used in earlier releases.

The rules have four sources: `skills/using-razorback/references/session-start.md` (the short text a Claude Code or Codex lead gets at session start; `<!-- harness:<id> -->` blocks hold the parts for one host), `skills/using-razorback/SKILL.md` (the lead), `skills/using-razorback/references/subagent-rules.md` (dispatched subagents), and `skills/using-razorback/references/instruction-tier.md` (instruction-tier hosts).

Restricted external CLI reviewers invoked by `pre-merge-review` run without MCP under an enforced read-only allowlist. The lead supplies a sanitized source-backed evidence bundle, the reviewer reports missing evidence, and the lead verifies every finding against current source.

In **subagent-facing prompt files** (implementer/fix/reviewer prompts), state the evidence expected inline, for example "read the symbol and search for its callers". The `SubagentStart` hook supplies the evidence rules on Claude Code only.

## Naming Rules
- All skill cross-references use `razorback:` prefix, never `superpowers:`
- Plugin name in all user-facing text is "razorback" (lowercase)
- SessionStart hook announces "You have razorback."

## Dependencies
- No required tools. Work completes with the search and file read tools every host provides.
- Goldfish MCP server is **optional** — when available, it holds decision and handoff checkpoints, briefs, and recall. Checkpoints follow its selective policy: a consequential decision, a surprising failure, or unfinished work that needs a handoff. A warranted checkpoint is written before its commit and staged with it. Without Goldfish, the plan, the ledger, and git state carry recovery.

## Execution Model

**Default path:** the current agent does one coherent task directly: no plan file, worker, or task report. Process scales with uncertainty, consequence, and coordination, not with file or line counts. Clear work proceeds; unclear requirements get a question; consequential choices get the user's agreement unless the request already settled them.

**Delegated path:** when a plan has independent tasks, or tasks whose separate context has a clear benefit, and delegation is available and permitted, all plugin-tier harnesses (Claude Code, Codex CLI / ChatGPT desktop app, OpenCode, and frozen Cursor) use `subagent-driven-development`. The lead dispatches fresh implementer subagents, parallel when tasks are independent, with inline review by the lead.

**Ultracode (Claude Code):** when the user turns it on, the Workflow tool is the delegation engine, also for one coherent task. Ultracode sets how the work is done; razorback sets the scope, the finish line, the gate, and the authority to publish. `skills/using-razorback/references/workflow-tool.md` maps the delegation and review skills to scripts.

**Shared across all plugin-tier harnesses:**
- **A written plan the current agent runs** (dependent tasks, no delegation, or single-agent selected): `executing-plans`
- **A plan file** only for a handoff, a multi-session effort, or a coordination boundary: `writing-plans`. Plans describe outcomes, constraints, ownership, and checks, not prewritten code or steps; a task's Approach is a starting point the executor may improve on within the plan's contracts.
- **Ad-hoc parallel:** `dispatching-parallel-agents` (independent agent dispatch outside plans)
- **Small, local, reversible fixes:** `fixing-small-issues` (quick-fix tier: objective triage criteria, fix on current checkout, affected-scope verification; no worktree, no baseline suite run; returns to brainstorming triage when the fix outgrows the criteria)
- The agent reviews its completed changes (spec compliance + code quality) — no separate reviewer subagents
- **Deeper review, on request only:** `running-review-councils` (several reviewers, one topic each, one findings file in `docs/reviews/`, no fixes), `hostile-user-testing` (runs the app and attacks it), and `logging-and-auditing` (audit trail and log rules). None of them is a gate.
- **Stop rule:** when the request is met and checked, stop. New cases from the agent's own probes go in the report, not into the change. Exceptions: a regression that the change caused, and a small local bug on the path.
- **Suggestions:** `using-razorback` carries a short table of triggers (a login, sensitive records, public input, slow tests, a release). A match adds one line to the final report that names the skill. A suggestion never stops, delays, or gates the work.

**Per-harness bootstrap mechanics:**
- **Claude Code:** `hooks/session-start` injects `skills/using-razorback/references/session-start.md` without the blocks for other harnesses, a short restatement of the session rules; the full skill loads on demand. If that file is missing or empty, the hook injects `skills/using-razorback/SKILL.md` without the frontmatter and the blocks for other harnesses. In tests on 2026-12-27 (Claude Code 2.1.358, Opus 5.6) the short text kept the one habit that the full text had added, a branch before the commit: 15 of 15 runs.
- **Cursor:** same `hooks/session-start` script; platform detection keys on `CURSOR_PLUGIN_ROOT`, injects the filtered full skill, and emits `additional_context` (snake_case).
- **Antigravity:** no injected bootstrap; native skill discovery lists the skills. `agy plugin import` converts the `SessionStart` hook from `hooks/hooks.json`, and `hooks/session-start` prints `{}` there. In 16 runs on 2026-12-27 (agy 1.6.4, Gemini Neon High) the injected text gave no gain: 16 of 26 checks passed with it, 20 of 26 without it.
- **Codex CLI / ChatGPT desktop app:** the preferred install path is the Codex plugin defined by `.codex-plugin/plugin.json` and exposed through `.agents/plugins/marketplace.json`; local clone plus `~/.agents/skills/razorback/` symlink remains the development fallback. Native skill discovery lists the installed skills at startup. With the plugin, `hooks/session-start` also injects the short session text with a Codex block: how to load a skill, a trigger list (Codex 0.177+ hides skill descriptions by default), `fork_turns="none"`, and long waits. A rule that every Codex session needs belongs in that block, because few Codex leads open the reference files. Users see the raw SKILL.md content; one coherent task runs directly, delegated plan runs use `subagent-driven-development` when the session can spawn workers, and `executing-plans` otherwise. Tool-name mapping lives in `skills/using-razorback/references/codex-tools.md`.
- **OpenCode:** `.opencode/plugins/razorback.js` registers the skills directory and injects the bootstrap on the first user message (via `experimental.chat.messages.transform`). The plugin removes the frontmatter and the blocks for other harnesses, then adds the OpenCode tool mapping.
- **Copilot CLI (instruction-tier):** no bootstrap. Copilot reads `.github/copilot-instructions.md` natively, which carries the instruction-tier ruleset and nothing more.

### Autonomy

Once a plan is approved, or the user's request already authorized the work, razorback's execution skills run to completion without inter-task or inter-phase user confirmation. Stops are governed by the blocker taxonomy at `skills/using-razorback/references/blocker-taxonomy.md` (7 real-blocker categories; everything else is decide-and-note). A blocker stops its task and the tasks that depend on it, not the whole run. A blocker is real only when the agent cannot resolve it through reasonable plan-consistent judgment. One approval starts a run: the written spec on the architectural path, or the plan when no approved spec or request covers its choices. That approval question also carries the reviewer choice and the publication question (push, PR, merge when green, cleanup), so an approved run can end at a PR with no further stop; `razorback:finishing-a-development-branch` asks once at the end only when push or PR authority is still missing. Optional pre-merge external review via `razorback:pre-merge-review` runs after the affected-change and secrets scopes pass and before `razorback:finishing-a-development-branch`; the reviewer is chosen at approval time (codex, claude, or none). The branch gate and the source-control check each run once, in the finish skill, and the run report is one commit. An unmet criterion or an open Critical or Important finding ends the run `Partial` with a draft PR, never `Complete`. The run stops at PR creation unless the user or the project's `## Publication policy` (see `skills/using-razorback/references/publication-policy.md`) authorized a merge when the checks are green. After a merge, `skills/finishing-a-development-branch/scripts/after-merge.mjs` removes the merged branches and clean worktrees; it is a dry run without `--apply`. See `docs/plans/2026-04-18-autonomous-execution-design.md` for the full rationale.

## Version management

Razorback now has five version-bearing manifests (`package.json`, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `.claude-plugin/marketplace.json`). Keep them in sync with `./scripts/bump-version.sh`:

- `--check` reports current versions and detects drift
- `--check <version>` also requires the agreed version to equal `<version>`; CI passes the git tag on tag builds so manifests that went stale together cannot ship
- `--audit` runs `--check` plus grep-scans the repo for undeclared version references
- `<new-version>` bumps all five in one pass
- `--release [version]` publishes the GitHub release for tag `v<version>` (defaults to the agreed manifest version); `--dry-run` prints the title and notes without publishing, `--notes-file PATH` substitutes hand-written notes

The release step is the last one in the sequence: `npm run doctor` with `--home "$HOME"` (see the README release steps) → bump → commit `release: X.Y.Z <summary>` → `git tag -a vX.Y.Z` → `git push --follow-tags` → `--release`. The commit subject becomes the release title and its body becomes the release notes, so write the release commit message as the changelog entry. `--release` verifies the tagged commit's own manifests declare the version, so an older tag can be back-filled safely.

The `.version-bump.json` config drives the script. `.memories/` and `docs/plans/` are excluded from the audit because they freeze the version string at time of writing.

## What Not to Change
- Proportionate process: clear work proceeds directly; brainstorm, plan, and delegation are used when uncertainty, consequence, or coordination calls for them
- Outcome checks: root-cause investigation, test-first changes, review of completed changes, and truthful completion claims backed by fresh verification
- Anti-rationalization tables in skills (their rows guard both directions: ceremony for clear work, and silent consequential choices)
- Two-pass review of completed changes (spec compliance + code quality, done by the lead or current agent, not separate agents)
- Evidence-first exploration: read the code a change touches, find callers before changing a symbol, prove API shapes from current source
- Safeguards: explicit file ownership for parallel edits, source-control hygiene, secret scanning, and approval before push, publish, or release
- Single-repo marketplace layout (Claude Code reads `.claude-plugin/marketplace.json` from this repo; Codex reads `.agents/plugins/marketplace.json`)
- Autonomous-by-default execution (blocker-gated, not task-gated) with optional pre-merge external review
- Deeper review stays opt-in: councils, hostile-user runs, and the suggestion line are never gates on ordinary work
- These conventions are intentionally chosen for token efficiency and quality. `docs/plans/2026-09-24-workflow-comparison.md` records the comparison that tests the proportionate defaults against `v0.44.4`.
