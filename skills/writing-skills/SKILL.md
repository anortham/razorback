---
name: writing-skills
description: Authors and tests razorback skills test-first using baseline runs and pressure scenarios. Use when creating, editing, or verifying a skill or its frontmatter/description.
---

# Writing Skills

Writing a skill is TDD for process docs: run pressure scenarios without the skill, watch agents fail, write the minimal skill, watch them pass, close loopholes.

**Core principle:** if you did not watch an agent fail without the skill, you do not know whether it teaches the right thing.

**REQUIRED BACKGROUND:** razorback:test-driven-development (RED-GREEN-REFACTOR).

## When to Create a Skill

Create for non-obvious techniques reused across projects. Skip one-off fixes, standard practice, project conventions (`CLAUDE.md`), and mechanical checks (automate them). Never write a session narrative.

## File Organization

- Flat namespace (`~/.claude/skills` on Claude Code, `~/.agents/skills/` on Codex).
- Keep inline: principles, concepts, and code under 50 lines. Split out only heavy references (100+ lines) and reusable tools.
- `anthropic-best-practices.md` (this directory) holds the upstream best-practices pointer, razorback's departures, and a topic map.

## SKILL.md Structure

Frontmatter ([spec](https://agentskills.io/specification)): `name` (<=64 chars, lowercase/digits/hyphens, no XML, no `"anthropic"`/`"claude"`—`claude-cli` is grandfathered); `description` (non-empty, <=1024 chars, no XML; see CSO). Every razorback skill stays model-invoked.

```markdown
## Overview        — 1-2 sentence core principle + defining constraint
## When to Use     — symptoms, use cases, exclusions
## Core Pattern    — before/after comparison
## Quick Reference — table or bullets
## Implementation  — inline code or link to heavy reference
## Common Mistakes — failure modes + fixes
## It's working if — signals checkable without reopening the skill
```

## Claude Search Optimization (CSO)

**Description = what the skill gives, then when to use it.** Agents pick skills from this text alone.

- Open in third person with the outcome ("Finds…", "Runs…"), never the step sequence (steps let agents skip reading the body).
- Follow with `"Use when..."` triggers/symptoms/user phrases, and add a sibling boundary if needed (`"Not for X (razorback:Y)."`).
- Describe the problem, not language-specific symptoms (unless tech-specific—then say so). Third person only (no "you"/"your"); <500 chars.

```yaml
# ❌ Summarizes steps
description: Use when executing plans - dispatches subagent per task with code review
# ❌ Triggers only
description: Use when tests have race conditions, timing dependencies, or flaky results
# ✅ Outcome, then triggers
description: Replaces arbitrary sleeps with waits on the real condition. Use when tests have race conditions, timing dependencies, or flaky results.
```

- **Keywords:** error messages, symptoms ("flaky", "hanging"), synonyms ("timeout/hang/freeze"), tool/file names.
- **Naming:** gerunds for techniques (`fixing-small-issues`, `writing-plans`); `<tool>-cli` for single model CLIs (`codex-cli`). Name by action/insight (`condition-based-waiting`), never `helper`/`utils`.
- **Token budget:** getting-started <150 words; frequently loaded <200; others <500. Defer flags to `--help`; cross-reference instead of repeating; one example per pattern. No-op test: delete any sentence whose removal leaves GREEN unchanged (`wc -w`).
- **Cross-references:** marked skill names only (`**REQUIRED SUB-SKILL:** Use razorback:test-driven-development`). Never `@skills/...` links or bare paths.

## Flowcharts and Examples

Use flowcharts only for non-obvious decisions, early-stop loops, or "A vs B" choices (else use tables, code blocks, or numbered lists). Follow `graphviz-conventions.dot`. Render with `node "$SKILL_DIR/render-graphs.js" <skill-directory> [--combine]` (`SKILL_DIR` = this directory; needs Node.js + Graphviz `dot` on `PATH`; exits nonzero on error).

Give one complete, runnable example from a real scenario in the most relevant language—not five languages. When output format matters, include a template marked strict or default.

## The Iron Law

```
NO SKILL WITHOUT A FAILING TEST FIRST
```

Applies to new skills and to edits. Wrote or edited before testing? Delete it and start over. No exceptions for "simple additions", "just a section", or "documentation updates"; no keeping untested changes as "reference"; no "adapting" while tests run.

## Skill Types and How to Test Each

| Type | Test with | Passes when the agent |
|------|-----------|----------------------|
| **Technique** | Application, edge-case, and missing-info scenarios | applies it to a new scenario |
| **Pattern** | Recognition, application, and counter-example scenarios | identifies when and how to apply it |
| **Reference** | Retrieval, application, and gap scenarios | finds and applies the right info |
| **Discipline-enforcing** | Academic + combined-pressure scenarios (time + sunk cost + exhaustion) | follows the rule under maximum pressure |

## Common Rationalizations for Skipping Testing

| Excuse | Reality |
|--------|---------|
| "Skill is obviously clear" | Clear to you ≠ clear to other agents. Test it. |
| "It's just a reference" | References can have gaps, unclear sections. Test retrieval. |
| "Testing is overkill" | Untested skills have issues. Always. 15 min testing saves hours. |
| "I'll test if problems emerge" | Problems = agents can't use skill. Test BEFORE deploying. |
| "Too tedious to test" | Testing is less tedious than debugging bad skill in production. |
| "I'm confident it's good" | Overconfidence guarantees issues. Test anyway. |
| "Academic review is enough" | Reading ≠ using. Test application scenarios. |
| "No time to test" | Deploying untested skill wastes more time fixing it later. |

**All of these mean: Test before deploying. No exceptions.**

## Bulletproofing Discipline Skills

Under pressure, agents hunt for loopholes (see `persuasion-principles.md` for why counters hold and `testing-skills-with-subagents.md` for plugging holes):

- Forbid each observed workaround explicitly and state early: `**Violating the letter of the rules is violating the spirit of the rules.**`
- Quote RED excuses verbatim in `| Excuse | Reality |`, add `## Red Flags - STOP`, and put violation symptoms in `description`.

## RED-GREEN-REFACTOR for Skills

- **RED:** run scenarios WITHOUT the skill; record choices, verbatim excuses, and triggering pressures.
- **GREEN:** write the minimal skill fixing those failures—nothing hypothetical—and pass on every target model, including the smallest (Opus-adequate text can fail on Haiku).
- **REFACTOR:** counter each new excuse, re-run the failing scenario until it holds, then re-run the full set once.

Details: `testing-skills-with-subagents.md` (pressure scenarios, plugging holes, meta-testing) and `examples/CLAUDE_MD_TESTING.md` (worked campaign).

## Skill Creation Checklist

Complete one skill before starting the next:

- **RED:** 3+ scenarios (3+ combined pressures for discipline skills); verbatim baseline failures recorded.
- **GREEN:** valid frontmatter + CSO description; minimal skill; passes on every target model.
- **REFACTOR:** loopholes plugged (counters, rationalization table, red flags); full set re-verified.
- **Quality & Deploy:** follows template; no session narrative; supporting files (>100 lines with contents list) linked from `SKILL.md`; no dated/version-pinned claims outside an old-patterns note; commit and open a PR if broadly useful.

## It's working if

- Every new or edited skill has a documented RED baseline and GREEN pass.
- Rationalization tables quote baseline runs verbatim, not hypotheticals.
- Descriptions state outcome and triggers, never steps.
- Word counts meet budgets and every sentence passes the no-op test.
