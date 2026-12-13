import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { git, identityFlags, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { bashBlocks, section } from './helpers/markdown.mjs';
import { read } from './helpers/repo.mjs';

const reviewSkill = read('skills/requesting-code-review/SKILL.md');

function review(repo, scope, env = {}) {
  const body = section(reviewSkill, `### ${scope}`, { skipFences: true });
  const [command] = bashBlocks(body);
  assert.ok(command, `Missing review commands for ${scope}`);
  return spawnSync('bash', ['-ec', command], {
    cwd: repo, encoding: 'utf8', env: { ...process.env, ...env },
  });
}

test('review scopes distinguish project files, both local layers, new files and committed changes on main', t => {
  const repo = mkdtempSync(join(tmpdir(), 'review-scope-'));
  t.after(() => removeTree(repo));
  initRepository(repo, { branch: 'main' });
  const write = (name, text) => writeFileSync(join(repo, name), text);
  const commit = () => git(repo, ...identityFlags('tester', 'tester@example.org'), 'commit', '-qm', 'fixture');
  write('stable', 'baseline\n');
  write('local', 'original\n');
  write('.gitignore', 'ignored\n');
  git(repo, 'add', '.');
  commit();
  write('committed', 'change\n');
  git(repo, 'add', 'committed');
  commit();
  write('local', 'staged\n');
  git(repo, 'add', 'local');
  write('local', 'original\n');
  write('new file', 'new\n');
  write('ignored', 'do not review\n');
  const before = git(repo, 'status', '--short');
  const project = review(repo, 'Whole project');
  assert.equal(project.status, 0, project.stderr);
  assert.match(project.stdout, /stable/);
  assert.match(project.stdout, /new file/);
  assert.doesNotMatch(project.stdout, /ignored/);
  const local = review(repo, 'Local changes');
  assert.equal(local.status, 0, local.stderr);
  assert.equal(local.stdout.match(/local/g)?.length, 2);
  assert.match(local.stdout, /new file/);
  assert.doesNotMatch(local.stdout, /stable|committed|ignored/);
  const range = review(repo, 'Committed changes', { BASE: 'HEAD~1', HEAD_REF: 'main' });
  assert.equal(range.status, 0, range.stderr);
  assert.match(range.stdout, /committed/);
  assert.doesNotMatch(range.stdout, /stable|new file|local/);
  assert.notEqual(review(repo, 'Committed changes', { BASE: 'main', HEAD_REF: 'HEAD' }).status, 0);
  assert.equal(git(repo, 'status', '--short'), before);
});
