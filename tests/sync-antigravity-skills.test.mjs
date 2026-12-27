import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeTree } from './helpers/git-fixture.mjs';
import { root } from './helpers/repo.mjs';

const script = join(root, 'scripts/sync-antigravity-skills.mjs');
const skills = readdirSync(join(root, 'skills'));

function fixture(t) {
  const target = realpathSync(mkdtempSync(join(tmpdir(), 'razorback-agy-sync-')));
  t.after(() => removeTree(target));
  return target;
}

function sync(target, ...extra) {
  const result = spawnSync(process.execPath, [script, '--target', target, ...extra], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const isLink = (path) => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

test('sync links every skill, and a second run changes nothing', (t) => {
  const target = join(fixture(t), 'config/skills');

  sync(target);
  assert.deepEqual(readdirSync(target).toSorted(), skills.toSorted());
  assert.equal(realpathSync(join(target, 'brainstorming')), realpathSync(join(root, 'skills/brainstorming')));
  assert.match(sync(target), /0 links created, 0 dead links removed/);
});

test('sync removes only dead links that point into razorback', (t) => {
  const target = fixture(t);
  symlinkSync(join(root, 'skills/removed-skill'), join(target, 'removed-skill'), 'junction');
  symlinkSync(join(target, 'old-home/razorback/skills/brainstorming'), join(target, 'brainstorming'), 'junction');
  symlinkSync(join(target, 'elsewhere/skills/foreign'), join(target, 'foreign'), 'junction');

  sync(target);

  assert.equal(isLink(join(target, 'removed-skill')), false);
  assert.equal(realpathSync(join(target, 'brainstorming')), realpathSync(join(root, 'skills/brainstorming')));
  assert.equal(isLink(join(target, 'foreign')), true);
});

test('sync repairs a dead link from a removed worktree or a clone with another name', (t) => {
  const target = fixture(t);
  symlinkSync(join(target, 'feature-wt/skills/brainstorming'), join(target, 'brainstorming'), 'junction');
  symlinkSync(join(target, 'feature-wt/skills/other'), join(target, 'using-razorback'), 'junction');

  const output = sync(target);

  assert.match(output, /removed dead link brainstorming/);
  assert.equal(realpathSync(join(target, 'brainstorming')), realpathSync(join(root, 'skills/brainstorming')));
  assert.match(output, /kept using-razorback: .*not a razorback link/);
});

test('sync keeps an entry that is not its own and says so', (t) => {
  const target = fixture(t);
  mkdirSync(join(target, 'brainstorming'));
  writeFileSync(join(target, 'brainstorming/SKILL.md'), 'mine');

  assert.match(sync(target), /kept brainstorming: .*not a razorback link/);
  assert.equal(readFileSync(join(target, 'brainstorming/SKILL.md'), 'utf8'), 'mine');
});

test('a dry run changes nothing', (t) => {
  const target = fixture(t);
  assert.match(sync(target, '--dry-run'), new RegExp(`would create ${skills.length} links`));
  assert.deepEqual(readdirSync(target), []);
});
