import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterMerge } from '../skills/finishing-a-development-branch/scripts/after-merge.mjs';
import { git, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { root } from './helpers/repo.mjs';

const script = join(root, 'skills/finishing-a-development-branch/scripts/after-merge.mjs');
const config = { 'user.email': 'test@example.com', 'user.name': 'Test', 'commit.gpgsign': 'false' };

function write(dir, path, text = path) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
}

function commit(dir, path, text) {
  write(dir, path, text);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', `add ${path}`);
  return git(dir, 'rev-parse', 'HEAD').trim();
}

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'razorback-after-merge-')));
  t.after(() => removeTree(base));
  const origin = join(base, 'origin.git');
  git(base, 'init', '-q', '--bare', '-b', 'main', origin);
  const main = initRepository(join(base, 'main'), { branch: 'main', config });
  commit(main, '.gitignore', 'node_modules/\n.env\ntarget/\n.worktrees/\n');
  git(main, 'remote', 'add', 'origin', origin);
  git(main, 'push', '-qu', 'origin', 'main');
  return { base, origin, main };
}

function worktree(repo, branch, at = join(repo.main, '.worktrees', branch)) {
  git(repo.main, 'worktree', 'add', '-qb', branch, at, 'main');
  const tip = commit(at, `${branch}.txt`);
  git(at, 'push', '-qu', 'origin', branch);
  return { path: at, branch, tip };
}

function mergeOnOrigin(repo, branch, { squash = false } = {}) {
  const clone = join(repo.base, `merge-${branch}`);
  git(repo.base, 'clone', '-q', repo.origin, clone);
  for (const [key, value] of Object.entries(config)) git(clone, 'config', key, value);
  if (squash) {
    git(clone, 'merge', '-q', '--squash', `origin/${branch}`);
    git(clone, 'commit', '-qm', `squash ${branch}`);
  } else git(clone, 'merge', '-q', '--no-ff', '-m', `merge ${branch}`, `origin/${branch}`);
  git(clone, 'push', '-q', 'origin', 'main');
}

const branches = (dir) => git(dir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').trim().split('\n');
const noPulls = () => ({ pulls: [] });
const pullsAt = (pull) => () => ({ pulls: [{ number: 7, baseRefName: 'main', ...pull }] });
const run = (cwd, options = {}) => afterMerge({ cwd, findMergedPulls: noPulls, ...options });
const lineFor = (result, text) => result.lines.find((line) => line.includes(text)) ?? '';

test('a dry run names the work and changes nothing', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  const before = git(repo.main, 'rev-parse', 'main');

  const result = run(repo.main);

  assert.match(lineFor(result, 'branch done'), new RegExp(`^would delete branch done at ${done.tip.slice(0, 12)}: in origin/main$`));
  assert.match(lineFor(result, 'worktree'), /^would remove worktree .*done: clean$/);
  assert.match(lineFor(result, 'fast-forward'), /^would fast-forward main /);
  assert.ok(existsSync(done.path));
  assert.deepEqual(branches(repo.main), ['done', 'main']);
  assert.equal(git(repo.main, 'rev-parse', 'main'), before);
});

test('apply removes the clean worktree and the merged branch, and fast-forwards the base', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');

  const result = run(repo.main, { apply: true });

  assert.equal(result.failed, false, result.lines.join('\n'));
  assert.equal(existsSync(done.path), false);
  assert.deepEqual(branches(repo.main), ['main']);
  assert.equal(git(repo.main, 'rev-parse', 'main'), git(repo.main, 'rev-parse', 'origin/main'));
  assert.ok(existsSync(join(repo.main, 'done.txt')));
  assert.match(git(repo.main, 'ls-remote', 'origin', 'refs/heads/done'), /done/);
});

test('a worktree outside the repository, such as under .t3/worktrees, is handled like any other', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done', join(repo.base, '.t3/worktrees/main/done'));
  mergeOnOrigin(repo, 'done');

  run(repo.main, { apply: true });

  assert.equal(existsSync(done.path), false);
});

test('a squash merge counts only when the merged PR head is the local tip and the PR base is the base', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done', { squash: true });

  for (const [pull, reason] of [
    [{ headRefOid: '0'.repeat(40) }, /not merged/],
    [{ headRefOid: done.tip, baseRefName: 'feature' }, /not merged/],
  ]) {
    assert.match(lineFor(run(repo.main, { apply: true, findMergedPulls: pullsAt(pull) }), 'kept branch done'), reason);
    assert.ok(existsSync(done.path));
  }

  const result = run(repo.main, { apply: true, findMergedPulls: pullsAt({ headRefOid: done.tip }) });
  assert.match(lineFor(result, 'deleted branch done'), /PR #7 merged at this commit/);
  assert.deepEqual(branches(repo.main), ['main']);
});

test('unmerged work stays, and a failed PR lookup is named', (t) => {
  const repo = fixture(t);
  worktree(repo, 'open');

  const result = run(repo.main, { apply: true, findMergedPulls: () => ({ pulls: [], error: 'gh is not installed' }) });

  assert.match(lineFor(result, 'kept branch open'), /not merged into origin\/main \(PR lookup failed: gh is not installed\)/);
  assert.deepEqual(branches(repo.main), ['main', 'open']);
});

test('a new branch with no commits of its own is not taken for merged work', (t) => {
  const repo = fixture(t);
  git(repo.main, 'worktree', 'add', '-qb', 'just-started', join(repo.base, 'just-started'), 'main');

  const result = run(repo.main, { apply: true });

  assert.match(lineFor(result, 'kept branch just-started'), /no commits of its own/);
  assert.ok(existsSync(join(repo.base, 'just-started')));
});

test('the fast-forward keeps an ignored local file that the new base starts to track', (t) => {
  const repo = fixture(t);
  const clone = join(repo.base, 'other');
  git(repo.base, 'clone', '-q', repo.origin, clone);
  for (const [key, value] of Object.entries(config)) git(clone, 'config', key, value);
  write(clone, '.env', 'FROM BASE');
  git(clone, 'add', '-f', '.env');
  git(clone, 'commit', '-qm', 'track .env');
  git(clone, 'push', '-q', 'origin', 'main');
  write(repo.main, '.env', 'LOCAL');

  const result = run(repo.main, { apply: true });

  assert.match(lineFor(result, 'fast-forward'), /^did not fast-forward main/);
  assert.equal(readFileSync(join(repo.main, '.env'), 'utf8'), 'LOCAL');
});

test('a branch that the base fast-forwarded to is merged work', (t) => {
  const repo = fixture(t);
  worktree(repo, 'done');
  git(repo.main, 'push', '-q', 'origin', 'done:main');

  run(repo.main, { apply: true });

  assert.deepEqual(branches(repo.main), ['main']);
});

test('a dirty worktree and its branch stay', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  write(done.path, 'notes.txt');

  const result = run(repo.main, { apply: true });

  assert.match(lineFor(result, 'kept branch done'), /uncommitted or untracked files/);
  assert.ok(existsSync(join(done.path, 'notes.txt')));
  assert.deepEqual(branches(repo.main), ['done', 'main']);
});

test('ignored files block removal unless they are dependencies or build output', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  write(done.path, 'node_modules/a/index.js');
  write(done.path, 'target/debug/app');
  write(done.path, 'target/verification/trial.json');
  write(done.path, 'packages/web/.env');

  const blocked = run(repo.main, { apply: true });
  assert.match(lineFor(blocked, 'kept branch done'), /ignored files/);
  assert.match(lineFor(blocked, 'kept branch done'), /packages\/web\/\.env/);
  assert.match(lineFor(blocked, 'kept branch done'), /target\/verification/);
  assert.doesNotMatch(lineFor(blocked, 'kept branch done'), /node_modules|target\/debug/);

  removeTree(join(done.path, 'target/verification'));
  removeTree(join(done.path, 'packages'));
  run(repo.main, { apply: true });
  assert.equal(existsSync(done.path), false);
});

test('the current worktree, a dirty main worktree, and a locked worktree stay', (t) => {
  const repo = fixture(t);
  const current = worktree(repo, 'current');
  const locked = worktree(repo, 'locked');
  mergeOnOrigin(repo, 'current');
  mergeOnOrigin(repo, 'locked');
  git(repo.main, 'worktree', 'lock', locked.path);
  git(repo.main, 'checkout', '-qb', 'in-main');
  commit(repo.main, 'in-main.txt');
  git(repo.main, 'push', '-q', 'origin', 'in-main');
  mergeOnOrigin(repo, 'in-main');
  write(repo.main, 'notes.txt');

  const result = run(current.path, { apply: true });

  assert.match(lineFor(result, 'kept branch current'), /the worktree that this command runs in/);
  assert.match(lineFor(result, 'kept branch in-main'), /the main worktree .*uncommitted or untracked files/);
  assert.match(lineFor(result, 'kept branch locked'), /locked/);
  assert.deepEqual(branches(repo.main), ['current', 'in-main', 'locked', 'main']);
  assert.equal(git(repo.main, 'rev-parse', 'main'), git(repo.main, 'rev-parse', 'origin/main'));
});

test('an ignored file in a tracked folder with a build name blocks removal', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  commit(done.path, 'build/make.sh');
  git(done.path, 'push', '-q', 'origin', 'done');
  mergeOnOrigin(repo, 'done');
  write(done.path, 'build/.env', 'SECRET');
  write(done.path, 'build/node_modules/a/index.js');

  const result = run(repo.main, { apply: true });

  assert.match(lineFor(result, 'kept branch done'), /ignored files that git would delete: build\/\.env$/);
  assert.equal(readFileSync(join(done.path, 'build/.env'), 'utf8'), 'SECRET');
});

test('an ignored regular file with a build name blocks removal, and a linked dependency folder does not', (t) => {
  const repo = fixture(t);
  commit(repo.main, '.gitignore', 'node_modules\ndist\n.DS_Store\n');
  git(repo.main, 'push', '-q', 'origin', 'main');
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  mkdirSync(join(repo.base, 'shared'));
  symlinkSync(join(repo.base, 'shared'), join(done.path, 'node_modules'), 'junction');
  write(done.path, '.DS_Store');
  write(done.path, 'dist', 'notes');

  assert.match(lineFor(run(repo.main), 'kept branch done'), /ignored files that git would delete: dist$/);

  removeTree(join(done.path, 'dist'));
  assert.match(lineFor(run(repo.main), 'branch done'), /^would delete/);
});

test('a worktree whose folder is missing stays registered', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  renameSync(done.path, join(repo.base, 'moved'));

  const result = run(repo.main, { apply: true });

  assert.match(lineFor(result, 'kept branch done'), /folder .*done is missing; run git worktree repair or git worktree prune/);
  git(repo.main, 'worktree', 'repair', join(repo.base, 'moved'));
  assert.equal(git(join(repo.base, 'moved'), 'rev-parse', 'HEAD').trim(), done.tip);
});

test('a new branch cut from a branch that later merged stays unless its own PR merged', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  const fresh = join(repo.base, 'fresh');
  git(repo.main, 'worktree', 'add', '-qb', 'temporary', fresh, 'done');
  git(repo.main, 'branch', '-m', 'temporary', 'fresh');
  mergeOnOrigin(repo, 'done');

  const result = run(repo.main, { apply: true });

  assert.match(lineFor(result, 'kept branch fresh'), /no commits of its own/);
  assert.match(lineFor(result, 'deleted branch done'), /in origin\/main/);
  assert.ok(existsSync(fresh));

  run(repo.main, { apply: true, findMergedPulls: pullsAt({ headRefOid: done.tip }) });
  assert.deepEqual(branches(repo.main), ['main']);
});

for (const flag of ['--skip-worktree', '--assume-unchanged']) {
  test(`a local edit that ${flag} hides from git status blocks removal`, (t) => {
    const repo = fixture(t);
    const done = worktree(repo, 'done');
    mergeOnOrigin(repo, 'done');
    git(done.path, 'update-index', flag, 'done.txt');
    write(done.path, 'done.txt', 'LOCAL');

    const result = run(repo.main, { apply: true });

    assert.match(lineFor(result, 'kept branch done'), /git status does not check: done\.txt$/);
    assert.equal(readFileSync(join(done.path, 'done.txt'), 'utf8'), 'LOCAL');
  });
}

function mergedInMain(t) {
  const repo = fixture(t);
  git(repo.main, 'checkout', '-qb', 'in-main');
  commit(repo.main, 'only-here/in-main.txt');
  git(repo.main, 'push', '-q', 'origin', 'in-main');
  return repo;
}

const currentBranch = (dir) => git(dir, 'branch', '--show-current').trim();

test('a clean main worktree on a merged branch goes back to the base', (t) => {
  const repo = mergedInMain(t);
  mergeOnOrigin(repo, 'in-main');

  assert.match(lineFor(run(repo.main), 'would switch'), /^would switch the main worktree .* from in-main to main$/);
  assert.equal(currentBranch(repo.main), 'in-main');

  const result = run(repo.main, { apply: true });
  assert.equal(result.failed, false, result.lines.join('\n'));
  assert.match(lineFor(result, 'switched'), /^switched the main worktree .* from in-main to main$/);
  assert.equal(currentBranch(repo.main), 'main');
  assert.deepEqual(branches(repo.main), ['main']);
  assert.ok(existsSync(join(repo.main, 'only-here/in-main.txt')));
});

test('a main worktree on unmerged work is not switched', (t) => {
  const repo = mergedInMain(t);

  assert.match(lineFor(run(repo.main, { apply: true }), 'kept branch in-main'), /not merged/);
  assert.equal(currentBranch(repo.main), 'in-main');
});

test('a switch does not overwrite an ignored file, and a base in another worktree blocks it', (t) => {
  const repo = mergedInMain(t);
  mergeOnOrigin(repo, 'in-main');
  const clone = join(repo.base, 'merge-in-main');
  write(clone, '.env', 'tracked');
  git(clone, 'add', '-f', '.env');
  git(clone, 'commit', '-qm', 'track .env');
  git(clone, 'push', '-q', 'origin', 'main');
  write(repo.main, '.env', 'SECRET');

  const refused = run(repo.main, { apply: true });
  assert.equal(refused.failed, true);
  assert.match(lineFor(refused, 'kept branch in-main'), /git did not switch the main worktree/);
  assert.equal(readFileSync(join(repo.main, '.env'), 'utf8'), 'SECRET');
  assert.equal(currentBranch(repo.main), 'in-main');

  git(repo.main, 'worktree', 'add', '-q', join(repo.base, 'base'), 'main');
  assert.match(lineFor(run(repo.main), 'kept branch in-main'), /main is checked out in/);
});

test('the switch works from a folder that only the merged branch has', (t) => {
  const repo = mergedInMain(t);
  mergeOnOrigin(repo, 'in-main', { squash: true });
  const tip = git(repo.main, 'rev-parse', 'HEAD').trim();
  const clone = join(repo.base, 'merge-in-main');
  git(clone, 'rm', '-rq', 'only-here');
  git(clone, 'commit', '-qm', 'remove folder');
  git(clone, 'push', '-q', 'origin', 'main');

  const result = run(join(repo.main, 'only-here'), { apply: true, findMergedPulls: pullsAt({ headRefOid: tip }) });

  assert.equal(result.failed, false, result.lines.join('\n'));
  assert.deepEqual(branches(repo.main), ['main']);
});

test('long-lived branch names stay', (t) => {
  const repo = fixture(t);
  worktree(repo, 'develop');
  mergeOnOrigin(repo, 'develop');

  assert.match(lineFor(run(repo.main, { apply: true }), 'kept branch develop'), /long-lived/);
});

test('a base that has local commits or local changes is not moved', (t) => {
  const repo = fixture(t);
  worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  write(repo.main, '.gitignore', 'changed\n');
  assert.match(lineFor(run(repo.main, { apply: true }), 'did not fast-forward main'), /uncommitted changes/);

  git(repo.main, 'checkout', '-q', '--', '.gitignore');
  commit(repo.main, 'local.txt');
  assert.match(lineFor(run(repo.main, { apply: true }), 'did not fast-forward main'), /commits that origin\/main does not have/);
});

test('remote branches go only with the flag, and only when the remote tip is the merged tip', (t) => {
  const repo = fixture(t);
  worktree(repo, 'done');
  const moved = worktree(repo, 'moved');
  mergeOnOrigin(repo, 'done');
  mergeOnOrigin(repo, 'moved');
  const later = commit(moved.path, 'later.txt');
  git(moved.path, 'push', '-q', 'origin', 'moved');
  git(moved.path, 'reset', '-q', '--hard', 'HEAD~1');

  const result = run(repo.main, { apply: true, deleteRemote: true });

  assert.match(lineFor(result, 'remote branch done'), /^deleted remote branch done/);
  assert.match(lineFor(result, 'remote branch moved'), /^kept remote branch moved: .*other commits/);
  assert.equal(git(repo.main, 'ls-remote', 'origin', 'refs/heads/done'), '');
  assert.match(git(repo.main, 'ls-remote', 'origin', 'refs/heads/moved'), new RegExp(later));
});

test('a failed fetch stops the run before any change', (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done');
  removeTree(repo.origin);

  assert.throws(() => run(repo.main, { apply: true }), /Cannot fetch/);
  assert.ok(existsSync(done.path));
});

test('the command asks gh for merged PRs of the branch', { skip: process.platform === 'win32' }, (t) => {
  const repo = fixture(t);
  const done = worktree(repo, 'done');
  mergeOnOrigin(repo, 'done', { squash: true });
  const bin = join(repo.base, 'bin');
  write(bin, 'gh', `#!/bin/sh\ncase "$*" in\n*"--state merged"*"--head done"*) echo '[{"number":9,"headRefOid":"${done.tip}","baseRefName":"main"}]' ;;\n*) exit 3 ;;\nesac\n`);
  chmodSync(join(bin, 'gh'), 0o755);

  const result = spawnSync(process.execPath, [script, '--apply'], { cwd: repo.main, encoding: 'utf8', env: { ...process.env, PATH: bin + delimiter + process.env.PATH } });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /deleted branch done at [0-9a-f]{12}: PR #9 merged at this commit/);
});

test('an unknown option is refused', () => {
  const result = spawnSync(process.execPath, [script, '--force'], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Unknown option: --force/);
});
