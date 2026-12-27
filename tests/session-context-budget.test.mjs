import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, root } from './helpers/repo.mjs';

const SKILL_DESCRIPTION_LIMIT = 220;
const SKILL_LIST_LIMIT = 6000;
const SESSION_TEXT_LIMIT = { 'claude-code': 3600, codex: 4600 };

const description = (file) => read(file).match(/^---\r?\n[\s\S]*?^description: (.+?)\r?$/m)[1];
const skills = readdirSync(join(root, 'skills'));

test('each skill description stays short, because every session pays for it', () => {
  for (const skill of skills) {
    const { length } = description(`skills/${skill}/SKILL.md`);
    assert.ok(length <= SKILL_DESCRIPTION_LIMIT, `${skill}: ${length} characters, limit ${SKILL_DESCRIPTION_LIMIT}`);
  }
});

test('the skill descriptions together stay inside the session budget', () => {
  const total = skills.reduce((sum, skill) => sum + description(`skills/${skill}/SKILL.md`).length, 0);
  assert.ok(total <= SKILL_LIST_LIMIT, `${total} characters, limit ${SKILL_LIST_LIMIT}`);
});

test('every skill description says when to use the skill', () => {
  for (const skill of skills) {
    assert.match(description(`skills/${skill}/SKILL.md`), /\. Use (when|for|before|only when|at) /, skill);
  }
});

test('the session text of each harness stays inside the session budget', () => {
  const file = join(root, 'skills/using-razorback/references/session-start.md');
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  for (const [harness, limit] of Object.entries(SESSION_TEXT_LIMIT)) {
    const { length } = text.replace(/<!-- harness:([a-z-]+) -->\n([\s\S]*?)<!-- \/harness -->\n?/g, (_, id, body) => (id === harness ? body : ''));
    assert.ok(length <= limit, `${harness}: ${length} characters, limit ${limit}`);
  }
});
