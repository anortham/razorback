# Razorback

**A development workflow that matches process to the task, for Claude Code, Codex CLI / ChatGPT desktop app, OpenCode, and Antigravity.**

> Website: [anortham.github.io/razorback](https://anortham.github.io/razorback/) — the setup path from nothing to a working install, on one page.

Razorback grew out of [Superpowers](https://github.com/obra/superpowers). It gives coding agents reusable skills for planning, testing, debugging and review. One agent handles straightforward work directly and can delegate independent tasks when the host supports it.

**[Jump to installation](#installation)** · [Claude Code](#claude-code) · [Codex and ChatGPT desktop](#codex-cli-and-chatgpt-desktop) · [OpenCode](#opencode) · [Antigravity](#antigravity) · [Copilot CLI, Cline, Kiro, Windsurf and Cursor](#project-rules)

## Why?

Coding agents waste effort in two ways: they run heavy process on clear work, and they guess at code they did not read. Razorback addresses both:

- **Process that fits the task**: clear work proceeds directly. A spec, a plan, or delegation is used only when uncertainty, consequence, or coordination calls for it.
- **Evidence rules apply to every worker**: the lead, implementers, reviewers, and fix workers read the code a change touches, find callers before changing a symbol, and prove API shapes from current source.
- **Parallel subagent dispatch with inline review by the lead** keeps the main agent's context clean while letting independent tasks move concurrently.
- **Autonomous execution of approved plans** with optional pre-merge external review (codex / claude) and, when Goldfish is installed, decision and handoff checkpoints; runs overnight without waking you for anything short of a real blocker

## Installation

Choose your host below. Run commands in a terminal with Git and the host CLI installed. Examples use macOS, Linux or Git Bash on Windows. Claude Code hooks need Bash. No build or npm install is required.

[Goldfish](https://github.com/anortham/goldfish) is optional. It saves decisions and handoffs across sessions. Delegation depends on the tools your session provides. A single agent can run the workflow on its own.

### Claude Code

```bash
claude plugin marketplace add anortham/razorback
claude plugin install razorback@razorback
claude plugin list
```

Look for `razorback@razorback` marked **enabled**. Start a new Claude Code session to load the hooks. For a shared project install, run the install line with `--scope project` from the project root instead of installing user-wide.

For local development, run `claude --plugin-dir ./razorback` from the parent of your clone.

### Codex CLI and ChatGPT desktop

Run these commands with the Codex CLI under the same user profile as the desktop app.

```bash
codex plugin marketplace add anortham/razorback
codex plugin add razorback@razorback
codex plugin list --marketplace razorback
```

Check for **installed, enabled**, then restart the CLI or desktop app and look for `using-razorback` in a new session. The [Codex guide](.codex/INSTALL.md) includes a skills-only alternative for macOS, Linux and Windows that works without the CLI. Choose one install method to avoid duplicate skills.

On Windows, install Git for Windows with Git Bash. PowerShell starts the hooks, and Git Bash runs their scripts. Open `/hooks` in Codex to review and trust the razorback hooks after installation and updates.

### OpenCode

For OpenCode 2.x, use [native skills](https://opencode.ai/docs/skills/) and [startup instructions](https://opencode.ai/docs/instructions/). The older plugin targets the 1.x API and fails to load on 2.5.1.

```bash
git clone https://github.com/anortham/razorback.git ~/razorback
```

Create `~/.config/opencode/opencode.json` for all projects or `opencode.json` in one project. In an existing config, append these entries to the corresponding arrays. If you already cloned razorback, use its location in both paths.

```json
{
  "skills": ["~/razorback/skills"],
  "instructions": ["~/razorback/skills/using-razorback/SKILL.md"]
}
```

Restart OpenCode, then run `opencode api skill.list` and look for `using-razorback` from your clone. See the [OpenCode guide](.opencode/INSTALL.md) for migration and troubleshooting.

### Antigravity

Run this with the [Antigravity CLI](https://antigravity.google/docs/skills/). Reuse an existing clone by skipping the first command and adjusting the path.

```bash
git clone https://github.com/anortham/razorback.git ~/razorback
agy plugin import ~/razorback
agy plugin list
```

Look for **razorback (enabled)**, then start a new session. The import includes skills, the review agent and the session hook. The hook adds no text in Antigravity, which finds the skills on its own. A warning about the unsupported Claude Code `SubagentStart` hook is expected.

For skills only on macOS or Linux, skip the import. After cloning, run these commands from the project root for one workspace. For all workspaces, leave out `--target`: the default is `~/.gemini/config/skills`.

```bash
node ~/razorback/scripts/sync-antigravity-skills.mjs --target .agents/skills
```

Run the same command again after each update. It links new skills and removes dead links that point into razorback. It keeps every other entry, including your own skill with the same name. Add `--dry-run` to see the changes first.

### Project rules

For these hosts, razorback supplies project instructions only. Click your file below, then save its contents at the same path under your project root. Create missing directories. **Merge into existing files** to preserve your team's instructions. Keep any header at the top.

| Host | Download and destination |
| --- | --- |
| Copilot CLI | [`.github/copilot-instructions.md`](https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.github/copilot-instructions.md) |
| Cline | [`.clinerules/razorback.md`](https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.clinerules/razorback.md) |
| Kiro | [`.kiro/steering/razorback.md`](https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.kiro/steering/razorback.md) |
| Windsurf | [`.windsurf/rules/razorback.md`](https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.windsurf/rules/razorback.md) |
| Cursor | [`.cursor/rules/razorback.mdc`](https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/.cursor/rules/razorback.mdc) |

Start a new session and check the host's rules or instructions list for the file. In Windsurf, select **Always On** if prompted for an activation mode. For another host that reads `AGENTS.md`, merge the [plain rules](skills/using-razorback/references/instruction-tier.md) into that file.

Cursor's existing [plugin](.cursor-plugin/plugin.json) is **frozen**. If your Cursor version supports local plugins, load the cloned repository root containing `.cursor-plugin/plugin.json`. Choose either the plugin or the rules file.

### Try it

In a fresh session, ask “Before changing a function's signature, what would you check?” Look for reading the implementation and finding callers. Use the installation checks above to confirm where the instructions came from.

## Toolkit doctor

Run the read-only doctor when you want to inspect selected Razorback installs:

```bash
npm run doctor -- --project-root /absolute/path/to/project --host codex \
  --install-root /absolute/path/to/razorback \
  --install-root /absolute/path/to/plugin-cache --json
```

Add `--home "$HOME"` to check the skill registrations in that home folder too:

- `codex-registrations`: Codex gets a skill twice, from the plugin and from a link
- `codex-skill-descriptions`: Codex hides the skill descriptions
- `antigravity-skill-links`: links that are missing or dead, against the first install root that lists skills

These checks read only `.codex/config.toml` and the skill folders. The output names the links, never other config values.

Choose `claude` or `codex` and pass every installation root to inspect. The command does not infer paths from the machine, scan beyond those roots and the `--home` folder, contact MCP servers, or change plugin files or host configuration. It reports plugin versions, skill roots and duplicates, required Claude hook assets, and whether known static files match the selected host. JSON uses schema version 1 with per-check `pass`, `warning`, `unknown`, or `fail` status. The command exits 0 when every check passes, 1 when it finds a warning, unknown, or failure, and 2 when its arguments or roots are invalid.

An `unknown` result means the selected host contract or a link target cannot be established from the supplied files. Static files cannot prove that the live host has loaded an install, that workspace root binding is active, or that MCP tools are connected. A symlink is followed only when its target is inside one of the selected roots. Output includes selected paths and safe version/skill identifiers, never full configuration files or credential values.

When the doctor finds duplicate skill registrations, it reports the selected paths and recommends a preferred plugin root only when the checked metadata identifies one. The doctor never removes registrations. Removing a duplicate requires separate approval, and cleanup should remove only the selected registration before checking the host's fresh skill inventory.

## Project Policy

Razorback does not need a separate project-policy file. Use the active project
instructions (`AGENTS.md`, `CLAUDE.md`, or the harness equivalent)
plus the approved plan.

To stop the same push and PR question on each branch, add this optional section to
your `AGENTS.md` or `CLAUDE.md`. Values are `yes`, `ask`, and `no`. Without it,
razorback asks one question for the whole chain.

```markdown
## Publication policy
- push: yes
- pr: yes
- merge-when-green: ask
- cleanup: yes
- release: ask
```

The same section in your global instruction file covers every repo that it names. When both files answer an entry, the stricter value wins.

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

Restart your host after updating. For a local development clone, pull changes in that clone.

**Claude Code** from the marketplace

```bash
claude plugin marketplace update razorback
claude plugin update razorback@razorback
```

**Codex CLI and ChatGPT desktop** from the marketplace

```bash
codex plugin marketplace upgrade razorback
codex plugin add razorback@razorback
```

**OpenCode**

```bash
git -C ~/razorback pull --ff-only
```

**Linked Antigravity skills** (use the same `--target` as at installation)

```bash
git -C ~/razorback pull --ff-only && node ~/razorback/scripts/sync-antigravity-skills.mjs
```

**Antigravity plugin** (replaces the imported copy, so preserve local edits first)

```bash
git -C ~/razorback pull --ff-only && agy plugin import ~/razorback --force
```

**Project rules** — compare the [download for your host](#project-rules) with your copy and merge the changes.

## Workflow

The core process scales with the task. Clear, ordinary work goes straight to TDD, review, and finish. Unclear or consequential work adds brainstorming, and work that needs a handoff or parallel workers adds a written plan.

**Execution model (primary path depends on harness):**
- **Autonomous by default:** once a plan is approved, or the request already authorized the work, execution runs to completion gated only by real blockers. One approval covers the design, the plan, the reviewer choice, and the publication question (push, PR, merge when green, cleanup); a plan that stays inside an approved spec starts without a second approval. A blocker is real only when the agent cannot resolve it through reasonable plan-consistent judgment. A blocker stops its task, not the whole run. A run with an unmet criterion or an open serious finding ends `Partial` with a draft PR, never `Complete`. An optional pre-merge external review (codex / claude) runs before the branch finish, and the branch gate runs once, after the review fixes. See [autonomous-execution design](docs/plans/2026-04-18-autonomous-execution-design.md) for the rationale.
- **One coherent task:** the current agent implements it directly. Consequential changes can use a separate test author without a plan file.
- **Independent tasks, or tasks that benefit from a separate context (any plugin-tier harness):** `subagent-driven-development` dispatches fresh implementer subagents (in parallel when tasks are independent), and the lead does inline review (spec compliance + code quality) per task.
- **A written plan with dependent tasks, or no delegation available:** `executing-plans` runs it in the current agent.
- **Ad-hoc parallel work (delegation available):** `dispatching-parallel-agents` for independent tasks outside plans.
- **Small, local, reversible fixes:** `fixing-small-issues` triages against objective criteria (≤ 2 files, ~20 lines, no contract changes) and fixes on the current checkout — no worktree, no baseline suite run, affected-scope verification only. Escalates to the standard flow the moment the fix outgrows the criteria.

**Verification and delegation:**
- Plans define language-agnostic verification scopes: worker red/green, worker ceiling, affected-change, branch gate, and expensive specialist gates.
- Concrete commands come from the target repo, not from razorback.
- The lead owns decomposition, integration review, escalation, and final branch verification.

### What earns a test?

Start with a behavior someone relies on. If an export is denied, one scenario can check both the response and the empty job queue. Keep business rule combinations in fast service tests. At the controller, exercise only what can break there, such as permission checks or error mapping. Before adding a test, ask which bug the closest existing case would miss.

For public contract changes, complex business rules, permissions, billing or data integrity, a fresh agent writes [acceptance tests](skills/test-driven-development/independent-acceptance.md) before implementation when permitted. The lead protects the agreed examples and checks any disputed expectation against the contract. When working solo, record the examples first. For permissions, billing and data integrity, prove the tests catch a realistic fault in a disposable copy.

For slow CI, [measure the suite](skills/refactoring-test-suites/SKILL.md) before pruning. Count actual case executions and setup time. A hundred database calls still cost a hundred calls when written as one parameterized test. See the [test quality evaluation](docs/test-quality-evaluation.md) for results and replay instructions.

**Visual digest (opt-in):**
- Long documents can ship a single-file HTML view beside the markdown, same basename — no build step, no external assets, light and dark.
- The component kit is [`skills/using-razorback/references/digest-kit.md`](skills/using-razorback/references/digest-kit.md): layout contract, kit CSS, status chips, hero figure with meter, timeline spine, tabs, and authoring rules.
- Three read moments can emit one: `brainstorming` at the User Review Gate (`<design-doc>.html`), `writing-plans` at the plan-save announcement (`<plan>.html`), and `finishing-a-development-branch` when it renders the morning report (the report's `.html` sibling).
- Digests are opt-in: ask for one in the session, or request them in project instructions. No skill writes one unprompted.

## Skills

| Skill | Purpose |
|-------|---------|
| using-razorback | Entry point (Claude Code gets a short version at session start): skill routing, execution model, evidence rules, and the one-line suggestions that never stop the work |
| brainstorming | Requirements exploration, design, approach selection |
| prototyping | Throwaway-code off-ramp from brainstorming for empirical design questions: logic TUIs or UI variants, captured on a `prototype/<slug>` branch |
| fixing-small-issues | Quick-fix tier: triage small defects/tweaks by objective criteria, fix in place, affected-scope verification |
| harvesting-debt | Debt ledger: collects the `razorback:` shortcut markers left by deliberate corner-cuts, flagging any that name no upgrade trigger |
| architecture-quality | Architecture and interface quality checks for planning, review, and test surface decisions; `design-principles.md` maps SOLID, KISS, YAGNI, and DRY to the checklist questions |
| writing-plans | Implementation plans that bind outcomes and contracts, not steps, with source-verified file paths |
| executing-plans | Default plan runner: the current agent runs a written plan |
| test-driven-development | Test observable outcomes first, protect independent acceptance cases and verify that high-risk tests catch a planted bug |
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
| finishing-a-development-branch | Branch gate, then autonomous push + PR with the morning report and its opt-in digest (forge-ladder fallback, merges only with recorded authority), or the interactive 4-option menu plus worktree cleanup; after a merge, `after-merge.mjs` removes merged branches and clean worktrees |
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
| subagent-driven-development/scripts/review-package | Writes the commit list, stat summary, and `BASE..HEAD` diff to one file the reviewer reads in a single call; `--worktree PATH...` packages uncommitted worker changes |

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

Run the doctor before you start, and again after step 5 when your own hosts are updated.
Fix each `warning` and `fail`. `workspace-root-binding` is always `unknown`.

```bash
npm run doctor -- --project-root "$PWD" --host codex --install-root "$PWD" --home "$HOME"
npm run sync:antigravity                   # only when antigravity-skill-links has a warning
```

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

After step 5, update your own hosts. In Codex, open `/hooks` and trust the razorback hooks
again after each update. An update changes the plugin content, so the earlier approval no
longer applies and Codex does not run the hooks.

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
