import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { git, identityFlags, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { read, root as repositoryRoot } from './helpers/repo.mjs';
import { PRE_MERGE_REVIEWER_PROMPTS, REVIEWER_CLI_SKILLS, REVIEWER_DOCUMENTS } from './helpers/reviewer-documents.mjs';

const helper = join(repositoryRoot, 'skills/security-review/scripts/prepare-review-artifact');
const bundleHelper = join(repositoryRoot, 'skills/security-review/scripts/prepare-review-bundle');
const redactor = join(repositoryRoot, 'skills/security-review/scripts/redact-outbound');
const sharedReviewDoc = 'skills/codex-cli/references/shared-cli-review.md';
const testRoot = mkdtempSync(join(tmpdir(), 'review-payload-transport-'));

test.after(() => removeTree(testRoot));

function completeBundle(size) {
  const prefix = [
    'Target: branch feature: 4 files changed, main..HEAD',
    'File stat:',
    '  4 files changed, 200 insertions(+), 20 deletions(-)',
    'Commit log:',
    'abc1234 review transport',
    'Diff:',
    '',
  ].join('\n');
  return `${prefix}${'diff-line\n'.repeat(Math.ceil((size - prefix.length) / 10))}`.slice(0, size);
}

function runHelper(payload, name) {
  const workspace = mkdtempSync(join(testRoot, `${name}-workspace-`));
  const payloadFile = join(testRoot, `${name}.md`);
  writeFileSync(payloadFile, payload, { mode: 0o600 });
  const result = spawnSync(process.execPath, [helper, workspace, payloadFile], {
    encoding: 'utf8',
  });
  return { payloadFile, result, workspace };
}

function redact(payload) {
  const result = spawnSync(process.execPath, [redactor], { encoding: 'utf8', input: payload });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function createSampleRepo() {
  const repo = mkdtempSync(join(testRoot, 'bundle-repo-'));
  const identity = identityFlags('bundle-test', 'bundle@example.com');
  initRepository(repo, { branch: 'main', config: { 'core.autocrlf': 'false' } });
  writeFileSync(join(repo, 'app.js'), 'export const value = 1;\n');
  git(repo, 'add', 'app.js');
  git(repo, ...identity, 'commit', '-qm', 'initial commit');
  writeFileSync(join(repo, 'app.js'), 'export const value = 2;\n');
  git(repo, 'add', 'app.js');
  git(repo, ...identity, 'commit', '-qm', 'update value');
  return repo;
}

let sharedRepo;
function getSampleRepo() {
  if (!sharedRepo) sharedRepo = createSampleRepo();
  return sharedRepo;
}

function parseShellAssignments(stdout) {
  const env = {};
  for (const line of stdout.trim().split('\n')) {
    const match = line.match(/^([A-Z_]+)='((?:[^']|'\\'')*)'$/);
    assert.ok(match, `unexpected assignment line: ${line}`);
    env[match[1]] = match[2].replaceAll("'\\''", "'");
  }
  return env;
}

function runBundle(args, { input = '', env = {} } = {}) {
  return spawnSync(process.execPath, [bundleHelper, ...args], {
    encoding: 'utf8',
    input,
    env: { ...process.env, ...env },
  });
}

test('large redacted review bundles are stored in the reviewer workspace', () => {
  const payload = completeBundle(276 * 1024);
  const { result, workspace } = runHelper(payload, 'large');

  assert.equal(result.status, 0, result.stderr);
  const artifact = result.stdout.trim();
  assert.ok(artifact, 'large payloads must return an artifact path');
  assert.equal(relative(workspace, artifact).startsWith('..'), false);
  assert.match(artifact, /\.razorback-review[\\/]review-input\.md$/);
  assert.equal(readFileSync(artifact, 'utf8'), payload);
  if (process.platform !== 'win32') {
    assert.equal(statSync(artifact).mode & 0o777, 0o600);
    assert.equal(statSync(dirname(artifact)).mode & 0o777, 0o700);
  }
  assert.ok(artifact.length < 4096, 'the artifact path must be safe to put in a prompt');
  const prompt = `Review the complete bundle at ${artifact}. Return only the required completion schema.`;
  assert.ok(Buffer.byteLength(prompt) < 4096, 'large-review prompt must remain bounded');
  assert.doesNotMatch(prompt, /diff-line/);
});

test('small redacted review bundles remain inline and create no artifact', () => {
  const { result, workspace } = runHelper(completeBundle(1024), 'small');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'inline');
  assert.equal(existsSync(join(workspace, '.razorback-review')), false);
});

test('small redacted review bundles require every labelled section', () => {
  const payload = completeBundle(1024).replace('Diff:\n', '');
  const { result, workspace } = runHelper(payload, 'small-missing-section');

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing required section: Diff:/i);
  assert.equal(existsSync(join(workspace, '.razorback-review')), false);
});

test('small prompts carry redacted instructions and large wrappers stay static', () => {
  const secretFocus = 'xai-abcdefghijklmnopqrstuvwxyz123456';
  const payload = [
    'Review the complete code-change bundle and return only the required completion schema.',
    `Focus area: ${secretFocus}`,
    '',
    completeBundle(1024),
  ].join('\n');
  const redactedPayload = redact(payload);
  const { result, workspace, payloadFile } = runHelper(redactedPayload, 'instruction');

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'inline');
  assert.match(readFileSync(payloadFile, 'utf8'), /Review the complete code-change bundle/);
  assert.match(readFileSync(payloadFile, 'utf8'), /Focus area: <REDACTED>/);
  assert.doesNotMatch(readFileSync(payloadFile, 'utf8'), new RegExp(secretFocus));
  assert.equal(existsSync(join(workspace, '.razorback-review')), false);
});

test('prepare-review-bundle exports a clean tree, redacts secrets, and keeps small bundles inline', () => {
  const repo = getSampleRepo();
  const caseTmp = mkdtempSync(join(testRoot, 'bundle-small-tmp-'));
  const secretFocus = 'xai-abcdefghijklmnopqrstuvwxyz123456';
  const secretDiff = '+const token = "ghp_' + 'A'.repeat(36) + '";\n';

  const result = runBundle(
    ['--project-dir', repo, '--target', 'branch main (HEAD~1..HEAD)', '--range', 'HEAD~1..HEAD', '--focus', secretFocus],
    { input: secretDiff, env: { TMPDIR: caseTmp, TMP: caseTmp, TEMP: caseTmp } },
  );

  assert.equal(result.status, 0, result.stderr);
  const vars = parseShellAssignments(result.stdout);
  assert.equal(vars.REVIEW_ARTIFACT, 'inline');
  assert.equal(existsSync(join(vars.REVIEW_ROOT, 'app.js')), true);
  assert.equal(existsSync(join(vars.REVIEW_ROOT, '.git')), false);
  assert.equal(existsSync(join(vars.REVIEW_ROOT, '.razorback-review')), false);

  const prompt = readFileSync(vars.REVIEW_PROMPT_FILE, 'utf8');
  assert.match(prompt, /Review the complete code-change bundle/);
  assert.match(prompt, /Focus area: <REDACTED>/);
  assert.match(prompt, /Target: branch main \(HEAD~1\.\.HEAD\)/);
  assert.match(prompt, /File stat:\n app\.js \| 2 \+-/);
  assert.match(prompt, /Commit log:\n[0-9a-f]+ update value/);
  assert.match(prompt, /Diff:\n\+const token = "<REDACTED>";/);
  assert.doesNotMatch(prompt, new RegExp(secretFocus));
  assert.doesNotMatch(prompt, /ghp_/);

  if (process.platform !== 'win32') {
    assert.equal(statSync(vars.REVIEW_PROMPT_FILE).mode & 0o777, 0o600);
  }

  // Verify the emitted shell assignments evaluate cleanly in bash.
  const evalCheck = spawnSync(
    'bash',
    ['-c', 'set -eu; BUNDLE=$(cat); eval "$BUNDLE"; test -d "$REVIEW_ROOT" && test -f "$REVIEW_PROMPT_FILE" && test "$REVIEW_ARTIFACT" = inline'],
    { encoding: 'utf8', input: result.stdout },
  );
  assert.equal(evalCheck.status, 0, evalCheck.stderr);

  rmSync(vars.REVIEW_PROMPT_FILE, { force: true });
  rmSync(vars.REVIEW_ROOT, { recursive: true, force: true });
  assert.deepEqual(readdirSync(caseTmp), [], 'no extra temp payload files should remain');
});

test('prepare-review-bundle packages >128 KiB bundles into a workspace artifact with a static wrapper and removes intermediate files', () => {
  const repo = getSampleRepo();
  const caseTmp = mkdtempSync(join(testRoot, 'bundle-large-tmp-'));
  const customInstruction = 'UNIQUE_INSTRUCTION_SHOULD_STAY_OUT_OF_WRAPPER';
  const focusText = 'UNIQUE_FOCUS_SHOULD_STAY_OUT_OF_WRAPPER';
  const largeDiff = `+const key = "sk-proj-${'D'.repeat(36)}";\n${'diff-line\n'.repeat(16000)}`;

  const result = runBundle(
    ['--project-dir', repo, '--target', 'branch main', '--instruction', customInstruction, '--focus', focusText],
    { input: largeDiff, env: { TMPDIR: caseTmp, TMP: caseTmp, TEMP: caseTmp } },
  );

  assert.equal(result.status, 0, result.stderr);
  const vars = parseShellAssignments(result.stdout);
  assert.notEqual(vars.REVIEW_ARTIFACT, 'inline');
  assert.match(vars.REVIEW_ARTIFACT, /\.razorback-review[\\/]review-input\.md$/);
  assert.equal(relative(vars.REVIEW_ROOT, vars.REVIEW_ARTIFACT).startsWith('..'), false);

  const wrapper = readFileSync(vars.REVIEW_PROMPT_FILE, 'utf8');
  assert.match(wrapper, /^Read and follow the complete redacted review bundle at:\n\n/);
  assert.ok(wrapper.includes(vars.REVIEW_ARTIFACT));
  assert.ok(Buffer.byteLength(wrapper) < 4096);
  assert.doesNotMatch(wrapper, new RegExp(customInstruction));
  assert.doesNotMatch(wrapper, new RegExp(focusText));
  assert.doesNotMatch(wrapper, /diff-line/);

  const artifactBody = readFileSync(vars.REVIEW_ARTIFACT, 'utf8');
  assert.ok(artifactBody.includes(customInstruction));
  assert.ok(artifactBody.includes(`Focus area: ${focusText}`));
  assert.match(artifactBody, /\+const key = "<REDACTED>";/);
  assert.doesNotMatch(artifactBody, /sk-proj-/);

  rmSync(vars.REVIEW_PROMPT_FILE, { force: true });
  rmSync(vars.REVIEW_ROOT, { recursive: true, force: true });
  assert.deepEqual(readdirSync(caseTmp), [], 'intermediate redacted payload file must be removed on large bundles');
});

test('prepare-review-bundle supports pre-built payloads with an existing --review-root and preserves caller root on failure', () => {
  const existingRoot = mkdtempSync(join(testRoot, 'caller-root-'));
  writeFileSync(join(existingRoot, 'tracked.txt'), 'ok\n');
  const caseTmp = mkdtempSync(join(testRoot, 'bundle-premerged-tmp-'));

  const ok = runBundle(['--review-root', existingRoot, '--payload-stdin'], {
    input: `${completeBundle(2048)}\nsecret_token=super-secret-value-123\n`,
    env: { TMPDIR: caseTmp, TMP: caseTmp, TEMP: caseTmp },
  });
  assert.equal(ok.status, 0, ok.stderr);
  const vars = parseShellAssignments(ok.stdout);
  assert.equal(vars.REVIEW_ROOT, existingRoot);
  assert.equal(vars.REVIEW_ARTIFACT, 'inline');
  assert.match(readFileSync(vars.REVIEW_PROMPT_FILE, 'utf8'), /secret_token=<REDACTED>/);
  rmSync(vars.REVIEW_PROMPT_FILE, { force: true });
  assert.deepEqual(readdirSync(caseTmp), []);

  const payloadFile = join(testRoot, 'prebuilt-bad.md');
  writeFileSync(payloadFile, 'Target: x\nFile stat:\nCommit log:\n'); // missing Diff:
  const bad = runBundle(['--review-root', existingRoot, '--payload-file', payloadFile], {
    env: { TMPDIR: caseTmp, TMP: caseTmp, TEMP: caseTmp },
  });
  assert.notEqual(bad.status, 0);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /missing required section: Diff:/i);
  assert.equal(existsSync(join(existingRoot, 'tracked.txt')), true, 'caller-supplied --review-root must not be deleted on failure');
  assert.deepEqual(readdirSync(caseTmp), [], 'temp files must be cleaned up on artifact failure');
});

test('prepare-review-bundle cleans up its exported review tree and temp files on redaction or export failure', () => {
  const repo = getSampleRepo();
  const caseTmp = mkdtempSync(join(testRoot, 'bundle-fail-tmp-'));
  const privateKeyBegin = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');

  const redactFail = runBundle(
    ['--project-dir', repo, '--target', 'branch main'],
    {
      input: `+${privateKeyBegin}\ntruncated-key-material`,
      env: { TMPDIR: caseTmp, TMP: caseTmp, TEMP: caseTmp },
    },
  );
  assert.notEqual(redactFail.status, 0);
  assert.equal(redactFail.stdout, '');
  assert.match(redactFail.stderr, /outbound redaction failed/i);
  assert.doesNotMatch(redactFail.stderr, /truncated-key-material/);
  assert.deepEqual(readdirSync(caseTmp), [], 'exported tree and temp files must be cleaned up on redaction failure');

  const exportFail = runBundle(
    ['--project-dir', repo, '--ref', 'refs/heads/no-such-branch', '--target', 'missing'],
    {
      input: '+line\n',
      env: { TMPDIR: caseTmp, TMP: caseTmp, TEMP: caseTmp },
    },
  );
  assert.notEqual(exportFail.status, 0);
  assert.equal(exportFail.stdout, '');
  assert.match(exportFail.stderr, /review tree export failed/i);
  assert.deepEqual(readdirSync(caseTmp), [], 'temp tree dir must be cleaned up on export failure');
});

test('review artifacts cannot be placed in a workspace with live Git metadata', () => {
  const payload = completeBundle(276 * 1024);
  const { result, workspace, payloadFile } = runHelper(payload, 'git-root');
  writeFileSync(join(workspace, '.git'), 'live metadata marker\n');

  const retry = spawnSync(process.execPath, [helper, workspace, payloadFile], { encoding: 'utf8' });

  assert.equal(result.status, 0, result.stderr);
  assert.notEqual(retry.status, 0);
  assert.match(retry.stderr, /must not contain \.git/i);
});

test('a large review bundle can be built again for a retry after the documented cleanup', () => {
  const reviewRoot = mkdtempSync(join(testRoot, 'retry-root-'));
  const payload = 'Target: t\nFile stat:\ns\nCommit log:\nc\nDiff:\n' + '+line\n'.repeat(30000);
  const build = () => runBundle(['--review-root', reviewRoot, '--payload-stdin'], { input: payload });
  assert.equal(build().status, 0);
  assert.notEqual(build().status, 0);
  const cleanup = read('skills/pre-merge-review/SKILL.md').match(/rm -f -- "\$REVIEW_ROOT\/(\.razorback-review\/review-input\.md)"/);
  assert.ok(cleanup, 'the retry step names the leftover artifact');
  rmSync(join(reviewRoot, cleanup[1]));
  const again = build();
  assert.equal(again.status, 0, again.stderr);
});

test('shared CLI review contract and pre-merge skill own the 128 KiB bundle transport contract', () => {
  const shared = read(sharedReviewDoc);
  assert.match(shared, /prepare-review-bundle/);
  assert.match(shared, /prepare-review-artifact/);
  assert.match(shared, /128 KiB/);
  assert.match(shared, /Read and follow the complete redacted review bundle at:/);
  assert.match(shared, /artifact path/i);
  assert.match(shared, /concise|bounded/i);

  const preMerge = read('skills/pre-merge-review/SKILL.md');
  assert.match(preMerge, /prepare-review-bundle/);
  assert.match(preMerge, /128 KiB/);
  assert.match(preMerge, /artifact path/i);
  assert.match(preMerge, /bounded/i);
  assert.match(preMerge, /REVIEW_ARTIFACT/);
});

test('every CLI reviewer skill and pre-merge reviewer prompt delegates payload transport cleanly', () => {
  for (const relativePath of REVIEWER_CLI_SKILLS) {
    const text = read(relativePath);
    assert.match(text, /shared-cli-review\.md/, `${relativePath} must reference shared-cli-review.md`);
    assert.match(text, /\$SKILL_DIR\/\.\.\/security-review\/scripts\/prepare-review-bundle/,
      `${relativePath} must invoke prepare-review-bundle`);
  }

  for (const relativePath of PRE_MERGE_REVIEWER_PROMPTS) {
    const text = read(relativePath);
    assert.match(text, /prepare-review-bundle/, `${relativePath} must delegate payload transport to prepare-review-bundle`);
    assert.match(text, /\$REVIEW_PROMPT_FILE/, `${relativePath} must pass $REVIEW_PROMPT_FILE to the reviewer`);
  }

  for (const relativePath of REVIEWER_DOCUMENTS) {
    const text = read(relativePath);
    assert.doesNotMatch(text, /printf[\s\S]{0,300}\$REVIEW_INSTRUCTION[\s\S]{0,120}\$REVIEW_ARTIFACT/,
      `${relativePath} must not interpolate the unredacted instruction into the large wrapper`);
  }
});

function scopedReview(repo, scope, ...args) {
  const temp = mkdtempSync(join(testRoot, 'scope-'));
  const result = runBundle(['--project-dir', repo, '--scope', scope, ...args],
    { env: { TEMP: temp, TMP: temp, TMPDIR: temp } });
  assert.equal(result.status, 0, result.stderr);
  const vars = parseShellAssignments(result.stdout);
  return { root: vars.REVIEW_ROOT, prompt: readFileSync(vars.REVIEW_PROMPT_FILE, 'utf8'), vars };
}

test('auto ignores untracked files and reviews the selected repository against its release base', () => {
  const repo = createSampleRepo();
  git(repo, 'branch', 'release/1', 'HEAD~1');
  writeFileSync(join(repo, 'private.md'), 'untracked');
  const { root, prompt, vars } = scopedReview(repo, 'auto', '--base', 'release/1');
  assert.equal(vars.REVIEW_SCOPE, 'branch');
  assert.match(prompt, /update value/);
  assert.match(prompt, /\+export const value = 2/);
  assert.equal(existsSync(join(root, 'private.md')), false);
  assert.match(readFileSync(join(root, 'app.js'), 'utf8'), /value = 2/);
  assert.doesNotMatch(prompt, /private\.md/);
});

test('working review exports the final tracked state without changing the index', () => {
  const repo = createSampleRepo();
  writeFileSync(join(repo, 'new file.js'), 'staged\n');
  git(repo, 'add', 'new file.js');
  writeFileSync(join(repo, 'new file.js'), 'final\n');
  rmSync(join(repo, 'app.js'));
  writeFileSync(join(repo, 'private.md'), 'untracked');
  const before = git(repo, 'diff', '--cached');
  const { root, prompt, vars } = scopedReview(repo, 'auto', '--base', 'main');
  assert.equal(vars.REVIEW_SCOPE, 'working-tree');
  assert.match(prompt, /base main does not apply/);
  assert.equal(existsSync(join(root, 'app.js')), false);
  assert.equal(existsSync(join(root, 'private.md')), false);
  assert.equal(readFileSync(join(root, 'new file.js'), 'utf8'), 'final\n');
  assert.match(prompt, /\+final/);
  assert.doesNotMatch(prompt, /\+staged|private\.md/);
  assert.equal(git(repo, 'diff', '--cached'), before);
});

test('empty and invalid scopes stop before reviewer dispatch', () => {
  const repo = createSampleRepo();
  for (const scope of ['auto', 'working-tree', 'branch', 'typo']) {
    const result = runBundle(['--project-dir', repo, '--scope', scope]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /no changes|invalid scope/);
    assert.equal(result.stdout, '');
  }
});

test('review and publication resolve the same branch even without a local tracking branch', () => {
  const repo = createSampleRepo();
  git(repo, 'update-ref', 'refs/remotes/origin/develop', 'HEAD~1');
  git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/develop');
  const resolver = join(repositoryRoot, 'skills/using-razorback/scripts/review-base.mjs');
  const result = spawnSync(process.execPath, [resolver, repo], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const vars = parseShellAssignments(result.stdout);
  assert.equal(vars.BASE_BRANCH, 'develop');
  assert.equal(vars.BASE_SHA, git(repo, 'rev-parse', 'HEAD~1').trim());
  assert.match(scopedReview(repo, 'branch').prompt, /develop/);
  for (const name of ['pre-merge-review', 'finishing-a-development-branch']) {
    assert.match(read('skills/' + name + '/SKILL.md'), /review-base\.mjs.*PLAN_BASE/);
  }
  for (const path of REVIEWER_CLI_SKILLS) {
    assert.match(read(path), /--project-dir "\$DIR" --scope/);
  }
});

test('the base resolver names an unmerged branch the work is stacked on when no base was given', () => {
  const repo = createSampleRepo();
  const resolver = join(repositoryRoot, 'skills/using-razorback/scripts/review-base.mjs');
  const resolve = (...args) => spawnSync(process.execPath, [resolver, repo, ...args], { encoding: 'utf8' });
  const commit = message => git(repo, ...identityFlags('t', 't@example.com'), 'commit', '-q', '--allow-empty', '-m', message);
  git(repo, 'branch', '-M', 'main');
  assert.equal(resolve().stderr, '');
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD~1');
  git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  git(repo, 'switch', '-qc', 'ahead-of-origin');
  assert.match(resolve().stderr, /^note: local main has 1 commit\(s\) that origin\/main does not\.[^\n]*\n$/);
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'main');
  git(repo, 'switch', '-qc', 'billing-core');
  commit('billing');
  git(repo, 'switch', '-qc', 'export');
  commit('export');

  const guessed = resolve();
  assert.equal(guessed.status, 0, guessed.stderr);
  assert.equal(parseShellAssignments(guessed.stdout).BASE_BRANCH, 'main');
  assert.match(guessed.stderr, /billing-core/);
  assert.doesNotMatch(guessed.stderr, /export/);

  assert.match(resolve('main').stderr, /billing-core/);

  const named = resolve('billing-core');
  assert.equal(parseShellAssignments(named.stdout).BASE_BRANCH, 'billing-core');
  assert.equal(named.stderr, '');

  git(repo, 'switch', '-q', 'billing-core');
  commit('billing moved on');
  git(repo, 'switch', '-q', 'export');
  const moved = resolve();
  assert.match(moved.stderr, /also belong to billing-core and are not on main;[^\n]*Pass that branch as the base/);
  assert.equal(resolve('billing-core').stderr, '');
  git(repo, 'switch', '-qc', 'cut-from-export');
  commit('unrelated later work');
  git(repo, 'switch', '-q', 'export');
  assert.doesNotMatch(resolve().stderr, /cut-from-export/);
});

test('inherited Git paths cannot redirect a scoped review to another checkout', () => {
  const repo = createSampleRepo();
  const other = createSampleRepo();
  writeFileSync(join(other, 'app.js'), 'unrelated\n');
  writeFileSync(join(repo, 'app.js'), 'selected\n');
  const temp = mkdtempSync(join(testRoot, 'inherited-'));
  const result = runBundle(['--project-dir', repo, '--scope', 'working-tree'], {
    env: { TEMP: temp, TMP: temp, TMPDIR: temp, GIT_DIR: join(other, '.git'), GIT_WORK_TREE: other },
  });
  assert.equal(result.status, 0, result.stderr);
  const vars = parseShellAssignments(result.stdout);
  assert.equal(readFileSync(join(vars.REVIEW_ROOT, 'app.js'), 'utf8'), 'selected\n');
  assert.doesNotMatch(readFileSync(vars.REVIEW_PROMPT_FILE, 'utf8'), /unrelated/);
});

test('unresolved conflicts cannot be staged by the snapshot builder', () => {
  const repo = createSampleRepo();
  const blob = git(repo, 'rev-parse', 'HEAD:app.js').trim();
  const result = spawnSync('git', ['update-index', '--index-info'], {
    cwd: repo, input: '0 ' + '0'.repeat(blob.length) + '\tapp.js\n100644 ' + blob + ' 2\tapp.js\n',
  });
  assert.equal(result.status, 0);
  const temp = mkdtempSync(join(testRoot, 'conflict-'));
  const check = runBundle(['--project-dir', repo, '--scope', 'auto'],
    { env: { TEMP: temp, TMP: temp, TMPDIR: temp } });
  assert.notEqual(check.status, 0);
  assert.match(check.stderr, /unmerged/);
  assert.deepEqual(readdirSync(temp), []);
});

test('auto reviews the branch in a clone without a checkout', () => {
  const repo = createSampleRepo();
  const clone = mkdtempSync(join(testRoot, 'no-checkout-'));
  git(repo, 'clone', '-q', '--no-checkout', repo, clone);
  assert.equal(scopedReview(clone, 'auto', '--base', 'HEAD~1').vars.REVIEW_SCOPE, 'branch');
  assert.equal(existsSync(join(clone, '.git', 'index')), false);
  const explicit = runBundle(['--project-dir', clone, '--scope', 'working-tree']);
  assert.match(explicit.stderr, /no Git index/);
});

test('working review keeps Git LFS clean filter writes outside the checkout', t => {
  const repo = createSampleRepo();
  if (spawnSync('git', ['lfs', 'version'], { cwd: repo }).status !== 0) return t.skip('Git LFS unavailable');
  git(repo, 'lfs', 'install', '--local', '--skip-repo');
  writeFileSync(join(repo, '.gitattributes'), 'app.js filter=lfs diff=lfs merge=lfs -text\n');
  writeFileSync(join(repo, 'app.js'), 'changed large file\n');
  const { prompt } = scopedReview(repo, 'working-tree');
  assert.match(prompt, /oid sha256:/);
  const objects = join(repo, '.git', 'lfs', 'objects');
  assert.deepEqual(existsSync(objects) ? readdirSync(objects) : [], []);
});
