---
title: Skill authoring best practices
url: https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices
description: Upstream best-practices pointer, razorback departures, and writing-skills/ topic map.
---

# Skill Authoring Best Practices

Upstream guide: [Skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices). `SKILL.md` already distills its core principles (conciseness, progressive disclosure, third-person descriptions, token budgets, testing). Read the upstream page directly for general platform notes such as degrees of freedom or executable script packaging.

## Razorback Departures

- **`claude-cli` name compatibility:** New skill names follow the Agent Skills spec (no `"anthropic"` or `"claude"`). `claude-cli` predates that rule and keeps its name so existing `razorback:claude-cli` references keep working.
- **TDD pressure-testing discipline:** Rather than informal iteration, razorback enforces `NO SKILL WITHOUT A FAILING TEST FIRST` (`SKILL.md`), using combined-pressure subagent scenarios and verbatim rationalization tables for discipline skills.
- **Cross-harness portability:** Skills use capability language instead of Claude-only tool names (Codex mappings live in `skills/using-razorback/references/codex-tools.md`) and reference sibling skills as `razorback:<skill-name>`.

## Topic Map (`writing-skills/`)

| Topic | File |
|-------|------|
| Frontmatter, structure, CSO, token budgets, Iron Law, checklist | `SKILL.md` |
| Pressure scenarios, pressure types, plugging holes, meta-testing | `testing-skills-with-subagents.md` |
| Why discipline counters hold under pressure | `persuasion-principles.md` |
| Flowchart style and `render-graphs.js` conventions | `graphviz-conventions.dot` |
| Worked documentation test campaign | `examples/CLAUDE_MD_TESTING.md` |
