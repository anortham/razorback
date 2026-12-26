import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { git, identityFlags, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { root } from './helpers/repo.mjs';

const scripts = join(root, 'skills/subagent-driven-development/scripts');

const testRoot = mkdtempSync(join(tmpdir(), 'sdd-workspace-'));
test.after(() => removeTree(testRoot));

const gitIdentity = identityFlags('t', 't@example.com');

function runScript(cwd, script, ...args) {
  return spawnSync('bash', [join(scripts, script), ...args], { cwd, encoding: 'utf8' });
}

function setupRepo(name = 'repo') {
  const input = join(testRoot, name);
  initRepository(input, { branch: 'main' });
  const repo = git(input, 'rev-parse', '--show-toplevel').trim();
  writeFileSync(join(repo, 'plan-a.md'), '# Plan A\n\n## Task 1: First thing\n\nDo the first thing.\n');
  writeFileSync(join(repo, 'plan-b.md'), '# Plan B\n\n## Task 1: Other thing\n\nDo the other thing.\n');
  mkdirSync(join(repo, 'plans', 'alpha'), { recursive: true });
  mkdirSync(join(repo, 'plans', 'beta'), { recursive: true });
  writeFileSync(join(repo, 'plans', 'alpha', 'plan.md'), '# Alpha plan\n');
  writeFileSync(join(repo, 'plans', 'beta', 'plan.md'), '# Beta plan\n');
  return repo;
}

function setupCommittedRepo(name) {
  const committed = setupRepo(name);
  git(committed, 'add', 'plan-a.md', 'plan-b.md');
  git(committed, ...gitIdentity, 'commit', '-qm', 'c1');
  writeFileSync(join(committed, 'f'), 'y\n');
  git(committed, 'add', 'f');
  git(committed, ...gitIdentity, 'commit', '-qm', 'c2');
  return committed;
}

const repo = setupRepo();
const sddBase = join(repo, '.razorback', 'sdd');

test('sdd-workspace without a plan file exits 2 with usage', () => {
  const result = runScript(repo, 'sdd-workspace');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage: sdd-workspace \[-C DIR\] \[--cleanup\] PLAN_FILE/);
});

test('sdd-workspace with a nonexistent plan file exits 2', () => {
  const result = runScript(repo, 'sdd-workspace', 'no-such-plan.md');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /no such plan file/);
});

test('two plans resolve to two distinct plan-scoped directories', () => {
  const a = runScript(repo, 'sdd-workspace', 'plan-a.md');
  const b = runScript(repo, 'sdd-workspace', 'plan-b.md');
  assert.equal(a.status, 0, a.stderr);
  assert.equal(b.status, 0, b.stderr);
  const dirA = normalize(a.stdout.trim());
  const dirB = normalize(b.stdout.trim());
  assert.equal(dirA, join(sddBase, 'plan-a-622bfa9a0830'));
  assert.equal(dirB, join(sddBase, 'plan-b-26c66ffe5996'));
  assert.notEqual(dirA, dirB);
  assert.ok(existsSync(dirA));
  assert.ok(existsSync(dirB));
});

function windowsShortPath(dir) {
  const result = spawnSync('cmd.exe', ['/d', '/s', '/c', `for %I in ("${normalize(dir)}") do @echo %~sI`], {
    encoding: 'utf8',
    windowsVerbatimArguments: true,
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('sdd-workspace accepts a working tree reached through a Windows 8.3 short path', {
  skip: process.platform !== 'win32' && 'only Windows has 8.3 short path names',
}, (t) => {
  const longRepo = normalize(setupRepo('repository-with-a-long-name'));
  const shortRepo = windowsShortPath(longRepo);
  if (shortRepo.toLowerCase() === longRepo.toLowerCase()) {
    t.skip('this volume creates no 8.3 short names');
    return;
  }

  const result = runScript(shortRepo, 'sdd-workspace', 'plan-a.md');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(normalize(result.stdout.trim()), join(longRepo, '.razorback', 'sdd', 'plan-a-622bfa9a0830'));
});

test('the workspace tree self-ignores via .razorback/sdd/.gitignore', () => {
  runScript(repo, 'sdd-workspace', 'plan-a.md');
  assert.equal(readFileSync(join(sddBase, '.gitignore'), 'utf8'), '*\n');
  writeFileSync(join(sddBase, 'plan-a-622bfa9a0830', 'artifact.md'), 'x\n');
  const status = git(repo, 'status', '--porcelain');
  assert.ok(!status.includes('.razorback'), status);
  git(repo, 'add', '-A');
  const staged = git(repo, 'diff', '--cached', '--name-only');
  assert.ok(!staged.includes('.razorback'), staged);
});

test('same basenames in different directories resolve to distinct hashed plan keys', () => {
  const alpha = runScript(repo, 'sdd-workspace', 'plans/alpha/plan.md');
  const beta = runScript(repo, 'sdd-workspace', 'plans/beta/plan.md');
  assert.equal(alpha.status, 0, alpha.stderr);
  assert.equal(beta.status, 0, beta.stderr);
  assert.equal(normalize(alpha.stdout.trim()), join(sddBase, 'plan-03374bad0d91'));
  assert.equal(normalize(beta.stdout.trim()), join(sddBase, 'plan-e610f5aaa9e2'));
  assert.notEqual(normalize(alpha.stdout.trim()), normalize(beta.stdout.trim()));
});

test('absolute, relative, and normalized spellings resolve to one plan workspace', () => {
  const spellings = [
    join(repo, 'plans', 'alpha', 'plan.md'),
    'plans/alpha/plan.md',
    'plans/alpha/../alpha/plan.md'
  ];
  const results = spellings.map((plan) => runScript(repo, 'sdd-workspace', plan));
  for (const result of results) {
    assert.equal(result.status, 0, result.stderr);
    assert.equal(normalize(result.stdout.trim()), join(sddBase, 'plan-03374bad0d91'));
  }
});

test('a plan outside the repository exits 2 without creating an artifact directory', () => {
  const isolatedRepo = setupRepo('outside-repo');
  const outsidePlan = join(testRoot, 'outside-plan.md');
  writeFileSync(outsidePlan, '# Outside plan\n');

  const result = runScript(isolatedRepo, 'sdd-workspace', outsidePlan);

  assert.equal(result.status, 2, result.stdout);
  assert.match(result.stderr, /outside repository/);
  assert.equal(existsSync(join(isolatedRepo, '.razorback')), false);
});

test('a matching legacy ledger resumes its basename workspace', () => {
  const legacyRepo = setupRepo('legacy-repo');
  const legacyDir = join(legacyRepo, '.razorback', 'sdd', 'plan-a');
  mkdirSync(legacyDir, { recursive: true });
  writeFileSync(join(legacyDir, 'progress.md'), '# Razorback SDD ledger — plan: plan-a.md\n');

  const result = runScript(legacyRepo, 'sdd-workspace', 'plan-a.md');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(normalize(result.stdout.trim()), legacyDir);
});

test('a mismatched legacy ledger is not shared with another plan', () => {
  const mismatchRepo = setupRepo('mismatch-repo');
  const legacyDir = join(mismatchRepo, '.razorback', 'sdd', 'plan-a');
  mkdirSync(legacyDir, { recursive: true });
  writeFileSync(join(legacyDir, 'progress.md'), '# Razorback SDD ledger — plan: plan-b.md\n');
  writeFileSync(join(legacyDir, 'keep.txt'), 'keep\n');

  const result = runScript(mismatchRepo, 'sdd-workspace', 'plan-a.md');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(normalize(result.stdout.trim()), join(mismatchRepo, '.razorback', 'sdd', 'plan-a-622bfa9a0830'));
  assert.equal(readFileSync(join(legacyDir, 'keep.txt'), 'utf8'), 'keep\n');
});

test('a pre-planted .razorback/sdd symlink to an outside directory exits 2 and leaves it untouched', () => {
  const outside = join(testRoot, 'outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'keep.txt'), 'keep\n');
  const trap = join(testRoot, 'trap');
  initRepository(trap, { branch: 'main' });
  const trapRepo = git(trap, 'rev-parse', '--show-toplevel').trim();
  writeFileSync(join(trapRepo, 'plan-a.md'), '# Plan A\n\n## Task 1: First thing\n\nDo the first thing.\n');
  mkdirSync(join(trapRepo, '.razorback'));
  symlinkSync(outside, join(trapRepo, '.razorback', 'sdd'));

  const result = runScript(trapRepo, 'sdd-workspace', 'plan-a.md');

  assert.equal(result.status, 2, result.stdout);
  assert.match(result.stderr, /escapes the repository/);
  assert.equal(readFileSync(join(outside, 'keep.txt'), 'utf8'), 'keep\n');
  assert.ok(!existsSync(join(outside, '.gitignore')));
  assert.deepEqual(readdirSync(outside), ['keep.txt']);
});

for (const component of ['.razorback', '.razorback/sdd', '.razorback/sdd/plan-a-622bfa9a0830', '.razorback/sdd/plan-a']) {
  test(`workspace refuses internal directory links at ${component}`, () => {
    const checkout = setupRepo(component.replaceAll('/', '-'));
    const src = join(checkout, 'src');
    mkdirSync(src);
    writeFileSync(join(src, 'progress.md'), '# Razorback SDD ledger — plan: plan-a.md\n');
    const link = join(checkout, component);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(src, link, 'junction');
    for (const options of [[], ['--cleanup']]) {
      const result = runScript(checkout, 'sdd-workspace', ...options, 'plan-a.md');
      assert.equal(result.status, 2, result.stdout);
      assert.match(result.stderr, /link/);
      assert.equal(result.stdout, '');
      assert.deepEqual(readdirSync(src), ['progress.md']);
    }
  });
}

for (const kind of ['symlink', 'hardlink']) {
  test(`workspace refuses a ${kind} at the ignore file`, () => {
    const checkout = setupRepo(kind);
    const base = join(checkout, '.razorback', 'sdd');
    mkdirSync(base, { recursive: true });
    const plan = join(checkout, 'plan-a.md');
    const before = readFileSync(plan, 'utf8');
    (kind === 'symlink' ? symlinkSync : linkSync)(plan, join(base, '.gitignore'));
    const result = runScript(checkout, 'sdd-workspace', 'plan-a.md');
    assert.equal(result.status, 2, result.stdout);
    assert.equal(readFileSync(plan, 'utf8'), before);
  });
}

test('workspace cleanup validates the ledger and all artifacts before deleting only one plan', () => {
  const checkout = setupRepo('cleanup');
  const workspace = normalize(runScript(checkout, 'sdd-workspace', 'plan-a.md').stdout.trim());
  const sibling = normalize(runScript(checkout, 'sdd-workspace', 'plan-b.md').stdout.trim());
  const cleanup = () => runScript(repo, 'sdd-workspace', '-C', checkout, '--cleanup', 'plan-a.md');
  const ledger = join(workspace, 'progress.md');
  writeFileSync(ledger, '# Razorback SDD ledger — plan: plan-b.md\n');
  assert.match(cleanup().stderr, /ledger/);
  writeFileSync(ledger, '# Razorback SDD ledger — plan: plan-a.md\n');
  const brief = join(workspace, 'task-1-brief.md');
  writeFileSync(brief, 'keep');
  const unknown = join(workspace, 'source.js');
  writeFileSync(unknown, 'source');
  assert.match(cleanup().stderr, /unknown/);
  assert.equal(readFileSync(brief, 'utf8'), 'keep');
  assert.equal(readFileSync(unknown, 'utf8'), 'source');
  removeTree(unknown);
  const result = cleanup();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(existsSync(workspace), false);
  assert.ok(existsSync(sibling));
  assert.equal(cleanup().status, 0);
  assert.equal(existsSync(workspace), false);
});

test('task-brief writes the brief into its plan directory', () => {
  const result = runScript(repo, 'task-brief', 'plan-a.md', '1');
  assert.equal(result.status, 0, result.stderr);
  const briefPath = result.stdout.match(/^wrote (.*): \d+ lines$/m)?.[1];
  assert.equal(normalize(briefPath), join(sddBase, 'plan-a-622bfa9a0830', 'task-1-brief.md'));
  assert.match(readFileSync(briefPath, 'utf8'), /## Task 1: First thing/);
});

test('task-brief gives every task the plan\'s Global Constraints once', () => {
  const checkout = setupRepo('constraints');
  const plan = [
    '# Plan', '', '## Global Constraints', '', '- Node 18 or later.', '```', '## not a heading', '```', '- No new dependencies.', '', '---', '',
    '## Verification Strategy', '', 'Branch gate: npm test', '',
    '### Task 1: First', '', 'Do one.', '', '### Task 2: Second', '', 'Do two.', '',
  ];
  const brief = (n, lines) => {
    writeFileSync(join(checkout, 'plan-a.md'), lines.join('\n'));
    const result = runScript(checkout, 'task-brief', 'plan-a.md', n);
    assert.equal(result.status, 0, result.stderr);
    const [, path, count] = result.stdout.match(/^wrote (.*): (\d+) lines$/m);
    const text = readFileSync(path, 'utf8');
    assert.equal(text.split('\n').length - 1, Number(count));
    return text;
  };

  for (const [n, own, other] of [['1', 'Do one.', 'Do two.'], ['2', 'Do two.', 'Do one.']]) {
    const text = brief(n, plan);
    assert.match(text, new RegExp(own));
    assert.doesNotMatch(text, new RegExp(other));
    assert.equal(text.match(/Global Constraints/g).length, 1);
    assert.match(text, /- Node 18 or later\.[\s\S]*## not a heading[\s\S]*- No new dependencies\./);
    assert.doesNotMatch(text, /Verification Strategy|Branch gate/);
  }

  const constraintsLast = [...plan.slice(12), '## Global Constraints', '', '- No new dependencies.', ''];
  for (const n of ['1', '2']) {
    assert.equal(brief(n, constraintsLast).match(/- No new dependencies\./g).length, 1);
  }
  assert.match(brief('1', plan.join('\r\n').split('\n')), /- No new dependencies\./);
  const adjacent = ['## Global Constraints', '', '- No new dependencies.', '', '### Task 1: First', '', 'Do one.', '', '### Task 2: Second', '', 'Do two.', ''];
  assert.doesNotMatch(brief('2', adjacent), /Do one/);
  assert.match(brief('2', adjacent), /- No new dependencies\./);
  assert.equal(brief('1', ['## Task 1: Alone', '', 'Do it.', '']), '## Task 1: Alone\n\nDo it.\n');
});

test('review-package requires the plan file first and writes into its plan directory', () => {
  git(repo, 'add', 'plan-a.md', 'plan-b.md');
  git(repo, ...gitIdentity, 'commit', '-qm', 'c1');
  writeFileSync(join(repo, 'f'), 'y\n');
  git(repo, 'add', 'f');
  git(repo, ...gitIdentity, 'commit', '-qm', 'c2');

  const legacy = runScript(repo, 'review-package', 'HEAD~1', 'HEAD');
  assert.equal(legacy.status, 2);
  assert.match(legacy.stderr, /usage: review-package \[-C DIR\] PLAN_FILE BASE HEAD/);

  const result = runScript(repo, 'review-package', 'plan-a.md', 'HEAD~1', 'HEAD');
  assert.equal(result.status, 0, result.stderr);
  const reviewPath = result.stdout.match(/^wrote (.*): \d+ commit/m)?.[1];
  assert.equal(dirname(normalize(reviewPath)), join(sddBase, 'plan-a-622bfa9a0830'));
  assert.match(reviewPath, /review-[0-9a-f]+\.\.[0-9a-f]+\.diff$/);
  assert.match(readFileSync(reviewPath, 'utf8'), /## Diff/);
});

test('sdd-repo stops with exit 2 outside a working tree and names the fix', () => {
  const outside = mkdtempSync(join(testRoot, 'outside-'));
  const result = runScript(outside, 'sdd-repo');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /must run from inside the git working tree/);
  assert.match(result.stderr, /git said:/);
});

test('sdd-repo --with-commit stops with exit 2 before the first commit', () => {
  const fresh = join(testRoot, 'fresh');
  initRepository(fresh, { branch: 'main' });
  const plain = runScript(fresh, 'sdd-repo');
  assert.equal(plain.status, 0, plain.stderr);
  const withCommit = runScript(fresh, 'sdd-repo', '--with-commit');
  assert.equal(withCommit.status, 2);
  assert.match(withCommit.stderr, /run 'git init' and make a first commit/);
});

test('the helpers take -C DIR and act on that working tree', () => {
  const other = setupRepo('other');
  git(other, 'add', 'plan-a.md');
  git(other, ...gitIdentity, 'commit', '-qm', 'base');
  writeFileSync(join(other, 'g'), 'z\n');
  git(other, 'add', 'g');
  git(other, ...gitIdentity, 'commit', '-qm', 'next');
  const elsewhere = mkdtempSync(join(testRoot, 'elsewhere-'));

  const ws = runScript(elsewhere, 'sdd-workspace', '-C', other, 'plan-a.md');
  assert.equal(ws.status, 0, ws.stderr);
  assert.equal(dirname(normalize(ws.stdout.trim())), join(other, '.razorback', 'sdd'));

  const brief = runScript(elsewhere, 'task-brief', '-C', other, 'plan-a.md', '1');
  assert.equal(brief.status, 0, brief.stderr);
  assert.ok(normalize(brief.stdout.match(/^wrote (.*): \d+ lines$/m)[1]).startsWith(join(other, '.razorback', 'sdd')));

  const pkg = runScript(elsewhere, 'review-package', '-C', other, 'plan-a.md', 'HEAD~1', 'HEAD');
  assert.equal(pkg.status, 0, pkg.stderr);
  assert.match(pkg.stdout, /1 commit\(s\)/);

  const bad = runScript(elsewhere, 'review-package', '-C', join(testRoot, 'no-such-dir'), 'plan-a.md', 'HEAD~1', 'HEAD');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /bad -C directory/);
});

test('review-package refuses an empty or non-descendant range with exit 3', () => {
  const committed = setupCommittedRepo('review-range');

  const same = runScript(committed, 'review-package', 'plan-a.md', 'HEAD', 'HEAD');
  assert.equal(same.status, 3);
  assert.match(same.stderr, /empty commit range/);

  const reversed = runScript(committed, 'review-package', 'plan-a.md', 'HEAD', 'HEAD~1');
  assert.equal(reversed.status, 3);
  assert.match(reversed.stderr, /HEAD is not a descendant of BASE/);
});

test('review-package --worktree packages only the named uncommitted files and leaves the index alone', () => {
  const checkout = setupCommittedRepo('review-worktree');
  writeFileSync(join(checkout, 'sibling'), 'other worker\n');
  writeFileSync(join(checkout, 'f'), 'first draft\n');
  writeFileSync(join(checkout, 'new [1].js'), 'created\n');
  git(checkout, 'rm', '-q', '--cached', 'plan-b.md');
  const before = git(checkout, 'status', '--porcelain');
  const pack = (base, ...paths) => runScript(checkout, 'review-package', 'plan-a.md', base, '--worktree', ...paths);

  const first = pack('HEAD', 'f', 'new [1].js', 'not-created-yet.js');
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stderr, /not-created-yet\.js/);
  const [, path] = first.stdout.match(/^wrote (.*): \d+ file\(s\), \d+ bytes$/m);
  const [, snapshot] = first.stdout.match(/^snapshot ([0-9a-f]{40,})$/m);
  const text = readFileSync(path, 'utf8');
  assert.match(text, /\+first draft/);
  assert.match(text, /\+created/);
  assert.doesNotMatch(text, /other worker/);
  assert.equal(git(checkout, 'status', '--porcelain'), before);

  writeFileSync(join(checkout, 'f'), 'second draft\n');
  const fix = pack(snapshot, 'f', 'new [1].js');
  assert.equal(fix.status, 0, fix.stderr);
  const fixPath = fix.stdout.match(/^wrote (.*): 1 file/m)[1];
  assert.notEqual(fixPath, path);
  const fixText = readFileSync(fixPath, 'utf8');
  assert.match(fixText, /-first draft\n\+second draft/);
  assert.doesNotMatch(fixText, /\+created/);

  const unchanged = pack('HEAD', 'plan-a.md');
  assert.equal(unchanged.status, 3);
  assert.match(unchanged.stderr, /no uncommitted change/);
  assert.equal(pack('HEAD').status, 2);

  writeFileSync(join(dirname(path), 'progress.md'), '# Razorback SDD ledger — plan: plan-a.md\n');
  writeFileSync(join(dirname(path), 'task-1-test-output.log'), 'ok\n');
  const cleanup = runScript(checkout, 'sdd-workspace', '--cleanup', 'plan-a.md');
  assert.equal(cleanup.status, 0, cleanup.stderr);
});

test('review-package names --worktree when a commit range is empty', () => {
  const checkout = setupCommittedRepo('review-hint');
  const result = runScript(checkout, 'review-package', 'plan-a.md', 'HEAD', 'HEAD');
  assert.equal(result.status, 3);
  assert.match(result.stderr, /--worktree/);
});

test('sdd-workspace keeps artifacts worktree-local and self-ignored in a linked git worktree', () => {
  const primary = setupCommittedRepo('worktree-primary');
  const primaryDir = normalize(runScript(primary, 'sdd-workspace', 'plan-a.md').stdout.trim());

  const worktree = join(testRoot, 'wt');
  git(primary, 'worktree', 'add', '-q', worktree, '-b', 'wt-feature');
  const worktreeRoot = git(worktree, 'rev-parse', '--show-toplevel').trim();
  const worktreeDir = normalize(runScript(worktree, 'sdd-workspace', 'plan-a.md').stdout.trim());

  assert.equal(worktreeDir, join(worktreeRoot, '.razorback', 'sdd', 'plan-a-622bfa9a0830'));
  assert.notEqual(worktreeDir, primaryDir);

  writeFileSync(join(worktreeDir, 'artifact.md'), 'y\n');
  assert.equal(git(worktree, 'status', '--porcelain'), '');

  const uncommittedPlan = join(primary, 'plan-uncommitted.md');
  writeFileSync(uncommittedPlan, '### Task 1: One\n');
  const fromMain = runScript(worktree, 'sdd-workspace', uncommittedPlan);
  assert.equal(fromMain.status, 0, fromMain.stderr);
  const planDir = normalize(fromMain.stdout.trim());
  assert.ok(planDir.startsWith(join(worktreeRoot, '.razorback')), planDir);
  writeFileSync(join(planDir, 'progress.md'), '# Razorback SDD ledger — plan: plan-uncommitted.md\n');
  writeFileSync(join(planDir, 'task-1-unit_tests.log'), 'ok\n');
  const cleaned = runScript(worktree, 'sdd-workspace', '--cleanup', uncommittedPlan);
  assert.equal(cleaned.status, 0, cleaned.stderr);
  assert.equal(existsSync(planDir), false);
});

test('task-brief matches a task id as a whole and keeps its lettered sub-tasks', () => {
  const plan = join(repo, 'plan-ids.md');
  writeFileSync(plan, [
    '# Plan', '', '## Task 6: Six', '', 'six body', '', '### Task 6b: Six bee', '', 'six-bee body', '',
    '## Task 2.1: Two point one', '', 'dotted body', '', '## Task A1: Letter first', '', 'lettered body', '',
    '## Task 61: Sixty-one', '', 'sixty-one body', '',
  ].join('\n'));

  const six = runScript(repo, 'task-brief', 'plan-ids.md', '6', join(testRoot, 'six.md'));
  assert.equal(six.status, 0, six.stderr);
  const sixText = readFileSync(join(testRoot, 'six.md'), 'utf8');
  assert.match(sixText, /six body/);
  assert.match(sixText, /six-bee body/);
  assert.doesNotMatch(sixText, /sixty-one body/);
  assert.doesNotMatch(sixText, /dotted body/);

  for (const [id, body] of [['2.1', 'dotted body'], ['A1', 'lettered body'], ['6b', 'six-bee body']]) {
    const out = join(testRoot, `task-${id}.md`);
    const result = runScript(repo, 'task-brief', 'plan-ids.md', id, out);
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(out, 'utf8'), new RegExp(body));
  }
});

test('task-brief keeps a nested or indented code block inside its task', () => {
  const block = ['````md', '```bash', '### Task 9: sample', '```', '````', '  ```', '## Task 8: sample', '  ```'];
  writeFileSync(join(repo, 'plan-nested.md'), ['### Task 1: One', ...block, '- [ ] criterion one', '', '### Task 2: Two', 'other', ''].join('\n'));
  const out = join(testRoot, 'nested.md');
  const result = runScript(repo, 'task-brief', 'plan-nested.md', '1', out);
  assert.equal(result.status, 0, result.stderr);
  const brief = readFileSync(out, 'utf8');
  assert.match(brief, /criterion one/);
  assert.doesNotMatch(brief, /Task 2/);
});

test('task-brief refuses a brief that an unclosed code fence would run to the end of the plan', () => {
  const plan = join(repo, 'plan-fence.md');
  writeFileSync(plan, ['# Plan', '', '## Task 1: One', '', '```bash', 'echo never closed', '', '## Task 2: Two', '', 'two body', ''].join('\n'));
  const out = join(testRoot, 'fence.md');
  const result = runScript(repo, 'task-brief', 'plan-fence.md', '1', out);
  assert.equal(result.status, 4);
  assert.match(result.stderr, /code fence opened at line 5 of plan-fence\.md never closes/);
  assert.ok(!existsSync(out));
});

test('task-brief names the English heading word when a plan has none', () => {
  const plan = join(repo, 'plan-es.md');
  writeFileSync(plan, ['# Plan', '', '## Tarea 1: Primera', '', 'cuerpo', ''].join('\n'));
  const result = runScript(repo, 'task-brief', 'plan-es.md', '1', join(testRoot, 'es.md'));
  assert.equal(result.status, 3);
  assert.match(result.stderr, /must use the English word "Task"/);
  assert.match(result.stderr, /## Tarea 1: Primera/);
});
