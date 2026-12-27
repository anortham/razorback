import test from 'node:test';
import assert from 'node:assert/strict';
import { section as markdownSection } from './helpers/markdown.mjs';
import { read } from './helpers/repo.mjs';

test('writing-plans requires the parallel execution contract header and fields', () => {
  const skill = read('skills/writing-plans/SKILL.md');

  assert.match(skill, /## Parallel Execution Contract/);
  assert.match(skill, /\*\*Contract inputs:\*\*/);
  assert.match(skill, /\*\*File ownership:\*\*/);
  assert.match(skill, /\*\*Serialization required:\*\*/);
  assert.match(skill, /\*\*Dependency reason:\*\*/);
});

test('writing-plans documents the compact single-task form', () => {
  const skill = read('skills/writing-plans/SKILL.md');

  assert.match(skill, /## Compact Single-Task Form/);
  const compact = section(skill, '## Compact Single-Task Form');
  assert.match(compact, /Not applicable - single task\./);
});

test('writing-plans routes task completion through commit mode instead of direct commit only', () => {
  const skill = read('skills/writing-plans/SKILL.md');

  assert.match(skill, /Apply commit mode/);
  assert.match(skill, /serial-worker-commit/);
  assert.match(skill, /parallel-lead-commit/);
  assert.doesNotMatch(skill, /verify pass → commit/);
  assert.doesNotMatch(skill, /\*\*Step 5: Commit\*\*/);
  assert.doesNotMatch(skill, /git add/);
  assert.doesNotMatch(skill, /git commit/);
  assert.doesNotMatch(skill, /worker-scope verification green, committed/i);
  assert.doesNotMatch(skill, /Tests pass and changes committed/);
  assert.doesNotMatch(skill, /Worker-scope verification passes, committed/);
  assert.doesNotMatch(skill, /frequent commits/);
});

test('planning and dispatch do not require Razorback-owned model routing', () => {
  const writingPlans = read('skills/writing-plans/SKILL.md');
  const sdd = read('skills/subagent-driven-development/SKILL.md');
  const implementerPrompt = read('skills/subagent-driven-development/implementer-prompt.md');
  const codexTools = read('skills/using-razorback/references/codex-tools.md');

  for (const content of [writingPlans, sdd, implementerPrompt, codexTools]) {
    assert.doesNotMatch(content, /RAZORBACK\.md/);
    assert.doesNotMatch(content, /Model Routing/);
    assert.doesNotMatch(content, /model-routing tier/i);
    assert.doesNotMatch(content, /mechanical tier/i);
    assert.doesNotMatch(content, /strategy tier/i);
    assert.doesNotMatch(content, /gate-review/i);
  }

  assert.match(sdd, /Use the harness default model unless/i);
  assert.match(codexTools, /Model choice is left to the lead agent/i);
});

test('subagent-driven-development validates safe batches and commit modes', () => {
  const skill = read('skills/subagent-driven-development/SKILL.md');

  assert.match(skill, /safe batch with 2\+ eligible tasks dispatches together/i);
  assert.match(skill, /Serializing a safe batch requires a recorded dependency or tool limitation/i);
  assert.match(skill, /parallel-lead-commit/);
  assert.match(skill, /serial-worker-commit/);
});

test('implementer and fix prompts support lead-commit and worker-commit modes', () => {
  const implementerPrompt = read('skills/subagent-driven-development/implementer-prompt.md');
  const fixPrompt = read('skills/subagent-driven-development/fix-prompt.md');

  for (const prompt of [implementerPrompt, fixPrompt]) {
    assert.match(prompt, /## Commit mode/);
  }
});

test('codex tools require parallel safe batches to use multiple spawn_agent calls in one turn', () => {
  const codexTools = read('skills/using-razorback/references/codex-tools.md');

  assert.match(codexTools, /multiple eligible safe tasks mean multiple `spawn_agent` calls in the same turn/i);
  assert.match(codexTools, /serializing requires a recorded dependency or tool limitation/i);
});

test('every Codex dispatch example excludes the parent conversation', () => {
  for (const path of [
    'skills/requesting-code-review/SKILL.md',
    'skills/subagent-driven-development/references/harness-dispatch.md',
  ]) {
    const dispatches = read(path).match(/spawn_agent\([^`]*\)/g) ?? [];

    assert.ok(dispatches.length > 0, path);
    for (const dispatch of dispatches) assert.match(dispatch, /fork_turns="none"/, path);
  }
});

test('a safe batch requires a check of the resources its commands write', () => {
  const skill = read('skills/subagent-driven-development/SKILL.md');

  assert.match(skill, /no unhandled shared resource/);
  assert.match(skill, /open the script behind each task's assigned command/);
});

test('codex tools reference documents V2 context isolation, event-driven waiting, and spawn routing', () => {
  const codexTools = read('skills/using-razorback/references/codex-tools.md');

  assert.match(codexTools, /fork_turns:\s*"none"/);
  assert.match(codexTools, /wait_agent` is an event subscription, not a poll/i);
  assert.match(codexTools, /300000|5-10 minutes/);
  assert.match(codexTools, /reasoning_effort/);
  assert.match(codexTools, /followup_task/);
});

// Bind each commit-mode name to its actual git behavior, so an inverted or
// corrupted definition fails instead of passing on mere string presence.
test('commit modes are bound to their git behavior in the worker prompts', () => {
  const implementerPrompt = read('skills/subagent-driven-development/implementer-prompt.md');
  const fixPrompt = read('skills/subagent-driven-development/fix-prompt.md');

  for (const prompt of [implementerPrompt, fixPrompt]) {
    assert.match(prompt, /`parallel-lead-commit`:[^\n]*do not run `git add` or `git commit`/);
    assert.match(prompt, /`serial-worker-commit`: after assigned verification passes, stage only your owned files, commit/);
    assert.match(prompt, /consequential decision or a surprising\s+failure, write a Goldfish checkpoint before the commit/);
  }
});

// Lock the parallel-lead-commit durability contract: commit before recording,
// record a real SHA (never "pending"), scope lead staging, and reconcile on resume.
test('subagent-driven-development enforces the parallel-lead-commit durability contract', () => {
  const skill = read('skills/subagent-driven-development/SKILL.md') + read('skills/subagent-driven-development/references/ledger.md');

  // Lead stages only owned files, never a broad add that sweeps sibling edits.
  assert.match(skill, /Never `git add -A`/);
  // Commit precedes the durable-progress record, and that record carries a real SHA.
  assert.match(skill, /the lead commits first, then records the SHA/);
  assert.match(skill, /lead commit <sha7>/);
  // The old record-before-commit "pending" marker must be gone.
  assert.doesNotMatch(skill, /lead commit pending/);
  // Recovery treats a missing/pending SHA as incomplete, not done.
  assert.match(skill, /INCOMPLETE/);
});

test('parallel-lead-commit includes plan progress in the lead commit', () => {
  const skill = read('skills/subagent-driven-development/SKILL.md');

  assert.match(skill, /tick the task's acceptance-criteria checkboxes\. When the checkpoint policy calls for a checkpoint, the lead writes it before the commit/i);
  assert.match(skill, /stage the reviewed task's owned files plus the plan file, and that checkpoint artifact when one exists/i);
  assert.match(skill, /then write the durable-progress line with the real commit SHA/i);
  assert.doesNotMatch(skill, /lead first stages that task's owned files and commits/i);
});

// The four contract fields must live inside EACH plan form, not just somewhere
// in the file — otherwise deleting them from the task template or compact form passes.
test('task template and compact plan form each carry the parallel-contract task fields', () => {
  const skill = read('skills/writing-plans/SKILL.md');
  const fields = [
    /\*\*Contract inputs:\*\*/,
    /\*\*File ownership:\*\*/,
    /\*\*Serialization required:\*\*/,
    /\*\*Dependency reason:\*\*/,
  ];

  const templates = read('skills/writing-plans/task-templates.md');
  const taskTemplate = section(templates, '## Task Template');
  const compact = section(skill, '## Compact Single-Task Form');

  for (const field of fields) {
    assert.match(taskTemplate, field);
    assert.match(compact, field);
  }
});

test('pre-merge-review carries no model-tier routing vocabulary', () => {
  const preMerge = read('skills/pre-merge-review/SKILL.md');
  const fixDispatch = read('skills/pre-merge-review/fix-dispatch-prompt.md');

  for (const content of [preMerge, fixDispatch]) {
    assert.doesNotMatch(content, /model tier/i);
    assert.doesNotMatch(content, /Model Routing/);
    assert.doesNotMatch(content, /mechanical tier/i);
    assert.doesNotMatch(content, /strategy tier/i);
    assert.doesNotMatch(content, /gate-review/i);
  }
});

// The plan forms embed ````markdown examples that themselves contain `## Parallel Execution Contract`,
// so a `## ` line inside a fenced code block must not end the section.
function section(content, heading) {
  return markdownSection(content, heading, { exact: true, includeHeading: true, endsAt: /^## /, skipFences: true });
}

test('codex tools reference says that agent_type works with every fork mode', () => {
  const codexTools = read('skills/using-razorback/references/codex-tools.md');

  assert.doesNotMatch(codexTools, /refuse `agent_type`/);
  assert.match(codexTools, /`agent_type` works with `fork_turns="none"` and with a full-history fork/);
});

test('the Codex install guide documents the setting that hides skill descriptions', () => {
  assert.match(read('.codex/INSTALL.md'), /\[features\]\nomit_skill_descriptions = false/);
});
