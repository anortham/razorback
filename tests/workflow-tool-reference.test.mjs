import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers/repo.mjs';

const REFERENCE = 'skills/using-razorback/references/workflow-tool.md';
const LINKED_FROM = [
  'skills/subagent-driven-development/SKILL.md',
  'skills/subagent-driven-development/references/harness-dispatch.md',
  'skills/requesting-code-review/SKILL.md',
  'skills/running-review-councils/SKILL.md',
  'skills/managing-review-campaigns/SKILL.md',
  'skills/dispatching-parallel-agents/SKILL.md',
];

test('each delegation and review skill points to the Workflow reference in one line', () => {
  for (const path of LINKED_FROM) {
    assert.equal(read(path).split('\n').filter((line) => line.includes('references/workflow-tool.md')).length, 1, path);
  }
});

test('the Workflow reference maps each delegation and review skill', () => {
  const reference = read(REFERENCE);
  for (const skill of ['subagent-driven-development', 'requesting-code-review', 'running-review-councils', 'managing-review-campaigns', 'dispatching-parallel-agents']) {
    assert.match(reference, new RegExp(`^\\| \`razorback:${skill}\` \\|`, 'm'), skill);
  }
});

test('each rule against reviewer subagents for planned work names the Ultracode exception', () => {
  for (const [path, rule] of [
    ['skills/subagent-driven-development/SKILL.md', /^One pass by the lead\. No reviewer subagents.*$/m],
    ['skills/requesting-code-review/SKILL.md', /^- After each task during plan execution: inline by the lead.*$/m],
    ['skills/requesting-code-review/SKILL.md', /^- Plan-execution reviews happened inline by the lead.*$/m],
    ['agents/code-reviewer.md', /^description: .*Not for plan execution.*$/m],
  ]) {
    assert.match(read(path).match(rule)?.[0] ?? '', /Ultracode/, `${path}: ${rule}`);
  }
});

test('Ultracode does not widen scope, authority, or the number of gates', () => {
  const reference = read(REFERENCE);
  assert.match(reference, /Ultracode sets how the work is done\. Razorback sets what is done\./);
  assert.match(reference, /does not grant push, PR, merge, or release authority/);
  assert.match(reference, /The lead runs the full gate once, after the last workflow/);
  assert.match(reference, /isolation: 'worktree'/);
});

test('the verify stage is only for findings without a reproduction', () => {
  assert.match(read(REFERENCE), /batch verifier only for findings without a reproduction/);
});

test('using-razorback says how Ultracode changes the default of one agent', () => {
  assert.match(read('skills/using-razorback/SKILL.md'), /<!-- harness:claude-code -->\n- \*\*Ultracode on:\*\* use the Workflow tool/);
});

test('the stop rule reaches every host', () => {
  for (const path of ['skills/using-razorback/SKILL.md', 'skills/executing-plans/SKILL.md', 'skills/using-razorback/references/session-start.md', 'skills/using-razorback/references/instruction-tier.md']) {
    assert.match(read(path), /When the (request|plan) is met and checked, stop\. New cases from your own probes go in the report, not into this change\./, path);
  }
});
