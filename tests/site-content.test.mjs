import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { read, readJson, root } from './helpers/repo.mjs';

const page = read('docs/site/index.html');
const skillDirs = fs
  .readdirSync(path.join(root, 'skills'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const matchAll = (pattern) => [...page.matchAll(pattern)].map((match) => match[1]);

test('site lists every skill directory and no removed skill', () => {
  const listed = [...new Set(matchAll(/data-skill="([^"]+)"/g))].sort();
  assert.deepEqual(listed, skillDirs);
});

test('site hero states the real skill count', () => {
  const counts = matchAll(/data-skill-count[^>]*>\s*(\d+)/g);
  assert.ok(counts.length > 0, 'no element carries data-skill-count');
  for (const count of counts) assert.equal(Number(count), skillDirs.length);
});

test('site does not hard-code the package version', () => {
  const { version } = readJson('package.json');
  assert.equal(page.includes(version), false, `index.html contains ${version}`);
});

test('every in-page anchor link points to an existing id', () => {
  const ids = new Set(matchAll(/\sid="([^"]+)"/g));
  const targets = matchAll(/href="#([^"]*)"/g);
  assert.ok(targets.length > 0);
  const missing = targets.filter((target) => !ids.has(target));
  assert.deepEqual(missing, []);
});

const readme = read('README.md');
const codexGuide = read('.codex/INSTALL.md');
const openCodeGuide = read('.opencode/INSTALL.md');

test('install guides give matching marketplace commands and checks', () => {
  for (const host of ['claude', 'codex']) {
    const action = host === 'claude' ? 'install' : 'add';
    const guides = host === 'claude' ? [readme, page] : [readme, page, codexGuide];
    for (const guide of guides) {
      assert.ok(guide.includes(`${host} plugin marketplace add anortham/razorback`));
      assert.ok(guide.includes(`${host} plugin ${action} razorback@razorback`));
      assert.ok(guide.includes(`${host} plugin list`));
      assert.doesNotMatch(guide, /multi_agent = true|marketplace update razorback --auto/);
    }
  }
});

test('OpenCode native setup loads skills and startup instructions from the same clone', () => {
  for (const guide of [readme, page, openCodeGuide]) {
    const config = JSON.parse(guide.match(/\{\s*"skills":\s*\[[^}]+\}/)?.[0] ?? '{}');
    assert.deepEqual(config.skills, ['~/razorback/skills']);
    assert.deepEqual(config.instructions, ['~/razorback/skills/using-razorback/SKILL.md']);
    assert.ok(guide.includes('opencode api skill.list'));
  }
});

test('both setup surfaces link directly to all shipped rules files', () => {
  for (const file of [
    '.github/copilot-instructions.md', '.clinerules/razorback.md', '.kiro/steering/razorback.md',
    '.windsurf/rules/razorback.md', '.cursor/rules/razorback.mdc',
  ]) {
    assert.ok(read(file).includes('# razorback rules'));
    for (const guide of [readme, page]) {
      assert.ok(guide.includes(`https://raw.githubusercontent.com/anortham/razorback/refs/heads/main/${file}`), file);
    }
  }
});

test('Antigravity distinguishes first import from replacing a staged copy', () => {
  for (const guide of [readme, page]) {
    assert.ok(guide.includes('agy plugin import ~/razorback\nagy plugin list'));
    assert.ok(guide.includes('agy plugin import ~/razorback --force'));
  }
});
