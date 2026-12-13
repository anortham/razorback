import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers/repo.mjs';

const AGY_SKILL = 'skills/agy-cli/SKILL.md';
const AGY_TROUBLESHOOTING = 'skills/agy-cli/references/troubleshooting.md';

test('agy-cli documents agy models pre-flight check without discarding stderr', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /agy models/);
  assert.doesNotMatch(skill, /agy models 2>\s*\/dev\/null/);
});

test('agy-cli documents dangerously-skip-permissions for headless runs', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /--dangerously-skip-permissions/);
  assert.match(skill, /auto-approve/i);
  assert.match(skill, /auto-denied|permission/i);
});

test('agy-cli documents sandbox profile for read-only reviews', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /--sandbox/);
  assert.match(skill, /terminal restrictions/i);
});

test('agy-cli documents disable-slash-commands in print mode', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /--disable-slash-commands/);
  assert.match(skill, /slash command/i);
});

test('agy-cli documents schema sanitization for Gemini API compatibility', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /del\(\."\$schema"\)/);
  assert.match(skill, /review_completed/);
  assert.match(skill, /boolean/);
});

test('agy-cli documents piping prompt from file without -p', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /flag needs an argument: -p/);
  assert.match(skill, /< "\$REVIEW_PROMPT_FILE"/);
  assert.match(skill, /omit `-p`/i);
});

test('agy-cli documents session resumption with -c and --conversation', () => {
  const skill = read(AGY_SKILL);
  const troubleshooting = read(AGY_TROUBLESHOOTING);

  assert.match(skill, /references\/troubleshooting\.md/);
  assert.match(troubleshooting, /agy -c/);
  assert.match(troubleshooting, /--conversation/);
});

test('agy-cli defines the Google provider for policy check', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /Provider for this skill: `google`/);
});

test('agy-cli passes --print-timeout 30m on review invocation', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /--print-timeout 30m/);
  assert.match(skill, /waits with no limit by default\s+\(`0s`\)/);
});

test('agy-cli delegates redaction and bundle packaging to prepare-review-bundle fail-closed', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /prepare-review-bundle"[\s\S]*?\|\| exit 1/);
});

test('agy-cli blocks the file write tool on second opinion and review', () => {
  const skill = read(AGY_SKILL);
  const denyRule = /--settings '\{"permissions":\{"deny":\["write_file\(\/\)"\]\}\}'/g;
  assert.equal(skill.match(denyRule)?.length, 3);
  const delegate = skill.split('## Delegate a Task')[1].split('## Sessions')[0];
  assert.doesNotMatch(delegate, /write_file/);
});

test('agy-cli states that the sandbox does not enforce read-only', () => {
  const skill = read(AGY_SKILL);
  assert.match(skill, /Read-only is not enforced/);
  assert.match(skill, /`--mode plan` did not stop writes/);
  assert.match(skill, /git status --short/);
});

test('agy-cli documents the resume aliases and the zero exit status on a denied run', () => {
  const troubleshooting = read(AGY_TROUBLESHOOTING);
  assert.match(troubleshooting, /`-r` and `--resume` are aliases for `--conversation`/);
  assert.match(troubleshooting, /exit status of 0 does not prove that a reply exists/);
});
