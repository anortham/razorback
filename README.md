# Razorback

**A development workflow that matches process to the task, for Claude Code, Codex CLI / ChatGPT desktop app, OpenCode, and Antigravity.**

> Website: [anortham.github.io/razorback](https://anortham.github.io/razorback/) — the setup path from nothing to a working install, on one page.

Razorback is a skill set for coding-agent harnesses, diverged from [Superpowers](https://github.com/obra/superpowers). It matches process to each task: clear work proceeds directly, and a plan or delegation is used when the task benefits from it. One coherent task runs directly in the current agent. A written plan runs through `executing-plans`, or through `subagent-driven-development` when its tasks are independent or benefit from a separate context.

**Supported harnesses.** Claude Code, Codex CLI / ChatGPT desktop app (rebranded from Codex), OpenCode, and Antigravity get the full plugin: skills, agents, bootstrap, and delegated execution. Cursor is **frozen** — its plugin support still works and is documented below, but it receives no new work. Copilot CLI is **instruction-tier**: it picks up razorback's ruleset from `.github/copilot-instructions.md` and nothing else. Cline, Kiro, Windsurf, and Cursor rules can use the same ruleset.

## Why?

Coding agents waste effort in two ways: they run heavy process on clear work, and they guess at code they did not read. Razorback addresses both:

- **Process that fits the task**: clear work proceeds directly. A spec, a plan, or delegation is used only when uncertainty, consequence, or coordination calls for it.
- **Evidence rules apply to every worker**: the lead, implementers, reviewers, and fix workers read the code a change touches, find callers before changing a symbol, and prove API shapes from current source.
- **Parallel subagent dispatch with inline review by the lead** keeps the main agent's context clean while letting independent tasks move concurrently.
- **Autonomous execution of approved plans** with optional pre-merge external review (codex / claude) and, when Goldfish is installed, decision and handoff checkpoints; runs overnight without waking you for anything short of a real blocker

## Requirements

- A supported harness: [Claude Code](https://docs.anthropic.com/en/docs/claude-code), [Codex CLI / ChatGPT desktop app](https://openai.com/codex/), [OpenCode](https://opencode.ai), or [Antigravity](https://github.com/google-deepmind) — plus frozen support for [Cursor](https://cursor.sh)
- [Goldfish MCP Server](https://github.com/anortham/goldfish) — optional; adds decision and handoff checkpoints, briefs, and recall. Without it, the plan, the ledger, and git state carry recovery.
- For Codex: enable `multi_agent = true` in `~/.codex/config.toml` so parallel execution skills can dispatch subagents

## Installation

Razorback is a pure-content plugin (skills, agents, hooks) — no build step or runtime dependencies required. Install paths below are all "pull from GitHub"; most harnesses support one-liner installs.

### Claude Code

```bash
/plugin marketplace add anortham/razorback
/plugin install razorback@razorback
```

Scope to a specific project instead of user-wide:

```bash
/plugin install razorback@razorback --scope project
```

Or clone and load locally for development:

```bash
git clone https://github.com/anortham/razorback.git
claude --plugin-dir /path/to/razorback
```

### Cursor (frozen)

Cursor support is frozen: it works as documented here, but receives no new development.

Cursor has a plugin marketplace, but razorback isn't listed there yet. For now, clone and point Cursor at the local checkout via its plugin-load mechanism:

```bash
git clone https://github.com/anortham/razorback.git ~/path/to/razorback
# Then in Cursor: add ~/path/to/razorback to your plugin paths
```

The plugin manifest at `.cursor-plugin/plugin.json` declares skills, agents, and hooks.

### Codex CLI / ChatGPT desktop app

The ChatGPT desktop app was rebranded from Codex; both use the same install path below.

Tell Codex:

```
Fetch and follow instructions from https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.codex/INSTALL.md
```

Preferred install: use the Codex plugin path documented in `.codex/INSTALL.md`. It installs razorback from the repo-scoped marketplace entry in `.agents/plugins/marketplace.json`, then relies on native skill discovery to load the bundled skills at startup.

Manual clone plus `~/.agents/skills/razorback` symlink remains the local-development fallback. Delegated execution skills (`subagent-driven-development`, `dispatching-parallel-agents`) still require Codex's `multi_agent` feature.

**Detailed docs:** [.codex/INSTALL.md](.codex/INSTALL.md)

### OpenCode

Tell OpenCode:

```
Fetch and follow instructions from https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.opencode/INSTALL.md
```

**Detailed docs:** [.opencode/INSTALL.md](.opencode/INSTALL.md)

### Antigravity (agy CLI / Antigravity IDE)

Antigravity natively discovers skills, rules, and plugins at both global and project levels, or via `agy plugin import`.

**Option 1: Import with `agy plugin import` (recommended for agy CLI)**

Clone razorback and import the plugin directly into Antigravity:

```bash
git clone https://github.com/anortham/razorback.git
agy plugin import /path/to/razorback
```

`agy plugin import` ingests razorback's skills, agents, and hooks, staging them into `~/.gemini/config`.

**Option 2: Global skills symlink (CLI & IDE)**

To make razorback skills available across all your Antigravity sessions and projects:

```bash
git clone https://github.com/anortham/razorback.git ~/source/razorback
mkdir -p ~/.gemini/config/skills
ln -s ~/source/razorback/skills/* ~/.gemini/config/skills/
```

Antigravity automatically discovers and progressively discloses skills in `~/.gemini/config/skills/`.

**Option 3: Project-specific skills (`.agents/skills`)**

To scope skills to an individual workspace without global configuration, link them into the repository's `.agents/skills/` directory:

```bash
mkdir -p .agents/skills
ln -s /path/to/razorback/skills/* .agents/skills/
```

### Copilot CLI (instruction-tier)

Copilot CLI gets the instruction-tier ruleset only — no skills, no agents, no delegated execution. Copy razorback's instruction-tier ruleset into the repo you work in; Copilot reads that path natively:

```bash
curl -fsSL https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.github/copilot-instructions.md \
  -o .github/copilot-instructions.md
```

If the repo already has a `.github/copilot-instructions.md`, merge the ruleset in rather than overwriting.

### Cline, Kiro, Windsurf, and Cursor rules (instruction-tier)

The same ruleset ships as a rules file for four more hosts. Each gets the ruleset only: no skills, no agents, no delegated execution. Copy the file your host reads into the repo you work in:

| Host | File |
|------|------|
| Cline | `.clinerules/razorback.md` |
| Kiro | `.kiro/steering/razorback.md` |
| Windsurf | `.windsurf/rules/razorback.md` |
| Cursor rules (without the frozen plugin) | `.cursor/rules/razorback.mdc` |

```bash
FILE=.clinerules/razorback.md   # or another path from the table
mkdir -p "$(dirname "$FILE")"
curl -fsSL "https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/$FILE" -o "$FILE"
```

### After Installation

Once loaded, razorback works automatically. The bootstrap path varies by harness:

1. **Session starts** — the `SessionStart` hook (Claude Code, Cursor), `messages.transform` (OpenCode), native skill discovery from the installed Codex plugin or fallback skills symlink (Codex), or global/workspace skill discovery and plugin import (Antigravity) surfaces the `using-razorback` skill.
2. **You request work** — the agent matches the process to the task: clear work proceeds directly, and unclear or consequential work loads the matching skill.
3. **Skills guide the workflow** — brainstorming, planning, TDD, execution, review, and verification use the execution strategy that fits your harness.

No configuration needed beyond plugin installation.

## Toolkit doctor

Run the read-only doctor when you want to inspect selected Razorback installs:

```bash
npm run doctor -- --project-root /absolute/path/to/project --host codex \
  --install-root /absolute/path/to/razorback \
  --install-root /absolute/path/to/plugin-cache --json
```

Choose `claude` or `codex` and pass every installation root to inspect. The command does not infer paths from the machine, scan beyond those roots, contact MCP servers, or change plugin files or host configuration. It reports plugin versions, skill roots and duplicates, required Claude hook assets, and whether known static files match the selected host. JSON uses schema version 1 with per-check `pass`, `warning`, `unknown`, or `fail` status. The command exits 0 when every check passes, 1 when it finds a warning, unknown, or failure, and 2 when its arguments or roots are invalid.

An `unknown` result means the selected host contract or a link target cannot be established from the supplied files. Static files cannot prove that the live host has loaded an install, that workspace root binding is active, or that MCP tools are connected. A symlink is followed only when its target is inside one of the selected roots. Output includes selected paths and safe version/skill identifiers, never full configuration files or credential values.

When the doctor finds duplicate skill registrations, it reports the selected paths and recommends a preferred plugin root only when the checked metadata identifies one. The doctor never removes registrations. Removing a duplicate requires separate approval, and cleanup should remove only the selected registration before checking the host's fresh skill inventory.

## Project Policy

Razorback does not need a separate project-policy file. Use the active project
instructions (`AGENTS.md`, `CLAUDE.md`, or the harness equivalent)
plus the approved plan.

Razorback owns process contracts:

- skill routing and evidence rules
- parallel-safety checks and file ownership
- commit mode for serial versus parallel batches
- verification scopes and gate ownership
- blocker handling and final branch verification

Model choice is not a Razorback contract. Use the harness default unless the
user, environment, or lead agent explicitly selects a different model for that
run.

## Updating

No harness auto-pulls new content on restart. You have to opt in to updates.

### Claude Code

**If installed via marketplace (recommended):** enable auto-updates once, then updates pull on each session start.

```bash
# Turn on auto-update for the razorback marketplace
/plugin marketplace update razorback --auto

# Or pull a one-off update manually
/plugin marketplace update razorback
/plugin install razorback@razorback
```

**If installed from a local clone:** `git pull` the repo. Claude Code reloads plugin content on the next session start.

### Cursor (frozen)

Update by `git pull` in the local clone and restarting Cursor.

### Codex CLI / ChatGPT desktop app

For the preferred plugin install path and the local clone fallback, follow the update instructions in [.codex/INSTALL.md](.codex/INSTALL.md).

### OpenCode

OpenCode installs razorback as a Bun-cached npm/git package. The reliable pattern is pin-and-bump:

```json
{
  "plugin": ["razorback@git+https://github.com/anortham/razorback.git#<version>"]
}
```

Change the tag in `opencode.json`, then restart OpenCode. Bun caches by the full spec, so changing `#ref` forces a fresh fetch.

Unpinned installs (`razorback@git+…razorback.git` with no `#ref`) may or may not refresh on restart depending on Bun version. If yours gets stuck, flush the cache:

```bash
# macOS/Linux
rm -rf ~/.config/opencode/node_modules/razorback
# Windows PowerShell
Remove-Item -Recurse -Force "$env:USERPROFILE\.config\opencode\node_modules\razorback"
```

Then restart OpenCode.

See [.opencode/INSTALL.md](.opencode/INSTALL.md) for more detail.

### Antigravity

**If installed via `agy plugin import`:** pull latest changes in your local clone and re-import:

```bash
cd /path/to/razorback && git pull
agy plugin import .
```

**If installed via symlinks:** `git pull` in your local clone:

```bash
cd /path/to/razorback && git pull
```

Antigravity automatically discovers the updated skills on the next session start.

### Copilot CLI (instruction-tier)

Re-run the `curl` from the install section to refresh `.github/copilot-instructions.md`.

### Cline, Kiro, Windsurf, and Cursor rules (instruction-tier)

Re-run the `curl` from the install section for the file your host reads.

## Workflow

The core process scales with the task. Clear, ordinary work goes straight to TDD, review, and finish. Unclear or consequential work adds brainstorming, and work that needs a handoff or parallel workers adds a written plan.

**Execution model (primary path depends on harness):**
- **Autonomous by default:** once a plan is approved, or the request already authorized the work, execution runs to completion gated only by real blockers. One approval covers the design, the plan, the reviewer choice, and the push and PR question; a plan that stays inside an approved spec starts without a second approval. A blocker is real only when the agent cannot resolve it through reasonable plan-consistent judgment. An optional pre-merge external review (codex / claude) runs before branch finish. See [autonomous-execution design](docs/plans/2026-04-18-autonomous-execution-design.md) for the rationale.
- **One coherent task:** the current agent does it directly. No plan file, worker, or task report.
- **Independent tasks, or tasks that benefit from a separate context (any plugin-tier harness):** `subagent-driven-development` dispatches fresh implementer subagents (in parallel when tasks are independent), and the lead does inline review (spec compliance + code quality) per task.
- **A written plan with dependent tasks, or no delegation available:** `executing-plans` runs it in the current agent.
- **Ad-hoc parallel work (delegation available):** `dispatching-parallel-agents` for independent tasks outside plans.
- **Small, local, reversible fixes:** `fixing-small-issues` triages against objective criteria (≤ 2 files, ~20 lines, no contract changes) and fixes on the current checkout — no worktree, no baseline suite run, affected-scope verification only. Escalates to the standard flow the moment the fix outgrows the criteria.

**Verification and delegation:**
- Plans define language-agnostic verification scopes: worker red/green, worker ceiling, affected-change, branch gate, and expensive specialist gates.
- Concrete commands come from the target repo, not from razorback.
- The lead owns decomposition, integration review, escalation, and final branch verification.

**Visual digest (opt-in):**
- Long documents can ship a single-file HTML view beside the markdown, same basename — no build step, no external assets, light and dark.
- The component kit is [`skills/using-razorback/references/digest-kit.md`](skills/using-razorback/references/digest-kit.md): layout contract, kit CSS, status chips, hero figure with meter, timeline spine, tabs, and authoring rules.
- Three read moments can emit one: `brainstorming` at the User Review Gate (`<design-doc>.html`), `writing-plans` at the plan-save announcement (`<plan>.html`), and `finishing-a-development-branch` when it renders the morning report (the report's `.html` sibling).
- Digests are opt-in: ask for one in the session, or request them in project instructions. No skill writes one unprompted.

## Skills

| Skill | Purpose |
|-------|---------|
| using-razorback | Entry point: skill routing, execution model, evidence rules, and the one-line suggestions that never stop the work |
| brainstorming | Requirements exploration, design, approach selection |
| prototyping | Throwaway-code off-ramp from brainstorming for empirical design questions: logic TUIs or UI variants, captured on a `prototype/<slug>` branch |
| fixing-small-issues | Quick-fix tier: triage small defects/tweaks by objective criteria, fix in place, affected-scope verification |
| harvesting-debt | Debt ledger: collects the `razorback:` shortcut markers left by deliberate corner-cuts, flagging any that name no upgrade trigger |
| architecture-quality | Architecture and interface quality checks for planning, review, and test surface decisions; `design-principles.md` maps SOLID, KISS, YAGNI, and DRY to the checklist questions |
| writing-plans | Implementation plans that bind outcomes and contracts, not steps, with source-verified file paths |
| executing-plans | Default plan runner: the current agent runs a written plan |
| test-driven-development | Red-green-refactor grounded in current source and test patterns; `writing-good-tests.md` is the test-design reference (name the break, exercise the real thing, mutation check) |
| systematic-debugging | Evidence-first root cause investigation before proposing fixes |
| diagnosing-performance | Measure-first diagnosis when the output is right but late; `bottleneck-catalog.md` names the recurring causes by layer and `measurement-playbook.md` carries the per-stack tools |
| refactoring-test-suites | Cuts a slow, bloated suite's time and test count while it keeps every bug the suite catches: speed fixes first, duplicates merged across layers, a planted bug for each deleted test, and the repo rules that grow the suite |
| requesting-code-review | Read-only project, subsystem, local change or commit review. Also covers inline plan reviews and standalone reviewer dispatch. |
| receiving-code-review | Process for acting on review feedback |
| managing-review-campaigns | Canonical bounded-review contract for repeated, multi-reviewer, and clean-only campaigns |
| running-review-councils | On-request council: several reviewers, one topic each (security, audit and logging, hostile user, performance, test quality, maintainability), over a diff or a subsystem; the lead checks each finding and writes one findings file in `docs/reviews/` for a later fix session |
| logging-and-auditing | The audit trail (who did what to which record, when, with what outcome) kept apart from the operational log, no sensitive values in logs, and tests that prove both |
| hostile-user-testing | Runs the app and attacks it as a user who wants to break it; each confirmed break stays in the repo as a known-failure test, and nothing is fixed unasked |
| verification-before-completion | Evidence-before-claims verification |
| building-feedback-loops | Self-validation: runs the changed behavior for real (browser, CLI, TUI, local fake upstream) and commits the loop when the repo has none |
| finishing-a-development-branch | Branch gate, then autonomous push + PR with the morning report and its opt-in digest (forge-ladder fallback, never merges), or the interactive 4-option menu plus worktree cleanup |
| dispatching-parallel-agents | Ad-hoc parallel agent dispatch |
| using-git-worktrees | Isolated workspace setup |
| writing-skills | Meta-skill for creating/editing skills |
| **subagent-driven-development** | **Delegated plan execution for independent tasks: fresh implementer subagents, parallel when independent, inline review by lead** |
| pre-merge-review | Optional external review (codex / claude) run before PR — verifies findings, dispatches fixes, emits morning-report block |
| cross-model-convergence | Adversarial find → verify → fix loop between the lead and an external reviewer (default codex) until a double-clean round or the round cap; includes the pre-implementation Doubt Pass |
| grounding-in-current-docs | Verify external framework/library/API behavior against current official docs when training knowledge may be stale |
| codex-cli | Invokes `codex exec` for second opinions and adversarial review |
| cursor-agent | Invokes Cursor Agent / Composer 2.5 Fast for bounded implementation while the current lead owns planning, review, and verification |
| claude-cli | Invokes `claude -p` for second opinions and adversarial review; omits `--bare` because it breaks OAuth auth |
| grok-cli | Invokes `grok -p` for second opinions, adversarial review, and delegation to xAI's Grok models |
| agy-cli | Invokes `agy -p` for second opinions, adversarial review, and delegation to Google Antigravity / Gemini models |
| security-review | Security lane: the `security-secrets` and `security-deps` branch-gate scopes, the external-model policy gate every outbound dispatch checks, and the canonical security checklist and redaction rules |
| report-issue | Files a GitHub issue against razorback with an environment bundle, after outbound redaction and the user's approval of the exact text |

## Prompt templates and scripts

| File | Purpose |
|------|---------|
| [Workflow decision evaluation](docs/workflow-evaluation.md) | Prepare blind baseline/revised packets and grade fresh-agent decisions with the local deterministic evaluator |
| subagent-driven-development/implementer-prompt.md | Implementer spawn: task assignment, file ownership, evidence directives, status protocol |
| subagent-driven-development/fix-prompt.md | Fix-round prompt with reviewer findings and reframed-context guidance |
| subagent-driven-development/spec-reviewer-prompt.md | Review guide: spec compliance criteria |
| subagent-driven-development/code-quality-reviewer-prompt.md | Review guide: code quality criteria |
| subagent-driven-development/scripts/sdd-workspace | Creates a separate directory for each plan. Use `--cleanup PLAN_FILE` after completion. The helper checks the ledger and refuses links or unknown files. |
| subagent-driven-development/scripts/task-brief | Extracts one task's full text from the plan into a brief file, so task text never passes through the lead's context |
| subagent-driven-development/scripts/review-package | Writes the commit list, stat summary, and `BASE..HEAD` diff to one file the reviewer reads in a single call |

## Test razorback

Install Node.js 22 or later and Git. On Windows, install Git for Windows with Git Bash.
Run `npm ci --ignore-scripts`, then `npm test` from the repository root.
The test command selects Git Bash automatically on Windows, including from PowerShell.
For one file, run `npm test -- tests/workflow-eval.test.mjs`.

To test a real agent decision, use the [blind probe](docs/workflow-evaluation.md#test-one-decision-with-a-fresh-agent).

## Version management

Razorback ships five version-bearing manifests (`package.json`, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.cursor-plugin/plugin.json`, `.claude-plugin/marketplace.json`). Keep them in sync with:

```bash
./scripts/bump-version.sh --check          # detect drift
./scripts/bump-version.sh --check 1.2.3    # also require the agreed version to equal 1.2.3
./scripts/bump-version.sh --audit          # check + scan for undeclared version references
./scripts/bump-version.sh <new-version>    # bump all five in one pass
```

CI runs `--check "${GITHUB_REF_NAME#v}"` on `v*` tag builds. Drift detection alone
cannot catch manifests that went stale together; comparing against the tag can.

### Releasing

```bash
./scripts/bump-version.sh 1.2.3            # 1. bump the five manifests
git commit -am "release: 1.2.3 <summary>"  # 2. the subject becomes the release title
git tag -a v1.2.3 -m "release: 1.2.3"      # 3. tag it
git push --follow-tags                     # 4. push commit + tag
./scripts/bump-version.sh --release        # 5. publish the GitHub release
```

`--release` defaults to the version the manifests declare. It refuses to publish
unless the tag exists locally and on `origin`, the tagged commit's own manifests
declare that version, the working tree is clean, and no release exists for the tag
yet. Older tags can be back-filled by naming the version — the Latest badge stays
with the newest tag.

Notes are generated from the tagged commit's body (trailers stripped) plus one
bullet per commit back to the previous tag. `release.excludeSubjects` in
`.version-bump.json` drops noise subjects from the bullet list.

```bash
./scripts/bump-version.sh --release --dry-run              # print title + notes, publish nothing
./scripts/bump-version.sh --release 1.2.3 --notes-file X   # publish hand-written notes instead
```

## License

MIT (diverged from Superpowers, also MIT)

## Credits

Based on [Superpowers](https://github.com/obra/superpowers) by Jesse Vincent.
