import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { git, identityFlags, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { locate } from './helpers/hook-harness.mjs';
import { bashBlocks, section } from './helpers/markdown.mjs';
import { read, root as repositoryRoot } from './helpers/repo.mjs';
import { PRE_MERGE_REVIEWER_PROMPTS } from './helpers/reviewer-documents.mjs';

const script = join(repositoryRoot, 'skills/pre-merge-review/scripts/prepare-review-tree');
const testRoot = mkdtempSync(join(tmpdir(), 'pre-merge-review-isolation-'));

test.after(() => removeTree(testRoot));

const gitIdentity = identityFlags('review-tree-test', 'test@example.com');

function createRepository() {
  const caseRoot = mkdtempSync(join(testRoot, 'case-'));
  const repo = join(caseRoot, 'repo');
  mkdirSync(repo, { recursive: true });
  initRepository(repo, { branch: 'main', config: { 'core.autocrlf': 'false' } });
  writeFileSync(join(repo, 'tracked.txt'), 'tracked\n');
  git(repo, 'add', 'tracked.txt');
  git(repo, ...gitIdentity, 'commit', '-qm', 'tracked baseline');
  return { caseRoot, repo };
}

let sharedReadOnlyFixture;
function getSharedReadOnlyRepo() {
  if (!sharedReadOnlyFixture) {
    sharedReadOnlyFixture = createRepository();
    writeFileSync(join(sharedReadOnlyFixture.repo, 'untracked.txt'), 'must stay out\n');
  }
  return sharedReadOnlyFixture.repo;
}

function runScript(repo, ref, output) {
  return spawnSync('bash', [script, repo, ref, output], {
    cwd: repo,
    encoding: 'utf8',
  });
}

function portablePath() {
  const bin = mkdtempSync(join(testRoot, 'portable-bin-'));
  for (const command of ['bash', 'git', 'node']) {
    const resolved = locate(command);
    assert.ok(resolved, `missing required command on PATH: ${command}`);
    symlinkSync(resolved, join(bin, command));
  }
  const tarBin = locate('tar');
  assert.ok(tarBin, 'missing required command on PATH: tar');
  const tar = join(bin, 'tar');
  writeFileSync(
    tar,
    `#!/bin/sh
for argument do
  case "$argument" in
    --no-same-owner|--no-same-permissions) exit 90 ;;
  esac
done
exec "${tarBin}" "$@"
`,
  );
  chmodSync(tar, 0o755);
  return bin;
}

test('exports the reviewed tracked tree without live git metadata or untracked files', () => {
  const repo = getSharedReadOnlyRepo();
  const output = join(mkdtempSync(join(testRoot, 'export-')), 'review-tree');

  const result = runScript(repo, 'HEAD', output);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(output, 'tracked.txt'), 'utf8'), 'tracked\n');
  assert.equal(existsSync(join(output, 'untracked.txt')), false);
  assert.equal(existsSync(join(output, '.git')), false);
  assert.ok(relative(repo, output).startsWith('..'), 'review tree must be outside the source repository');
});

test('exports the requested Git ref instead of the current worktree state', () => {
  const { caseRoot, repo } = createRepository();
  writeFileSync(join(repo, 'tracked.txt'), 'later\n');
  writeFileSync(join(repo, 'later.txt'), 'later\n');
  git(repo, 'add', 'tracked.txt', 'later.txt');
  git(repo, ...gitIdentity, 'commit', '-qm', 'later state');
  const output = join(caseRoot, 'review-tree');

  const result = runScript(repo, 'HEAD~1', output);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(output, 'tracked.txt'), 'utf8'), 'tracked\n');
  assert.equal(existsSync(join(output, 'later.txt')), false);
});

test('neutralizes a tracked symlink that resolves outside the exported tree', () => {
  const { caseRoot, repo } = createRepository();
  const outside = join(caseRoot, 'outside');
  mkdirSync(outside);
  writeFileSync(join(outside, 'marker.txt'), 'outside\n');
  symlinkSync(outside, join(repo, 'escape-absolute'));
  symlinkSync('../outside', join(repo, 'escape-relative'));
  git(repo, 'add', 'escape-absolute', 'escape-relative');
  git(repo, ...gitIdentity, 'commit', '-qm', 'tracked escaping symlink');
  const output = join(caseRoot, 'review-tree');

  const result = runScript(repo, 'HEAD', output);

  assert.equal(result.status, 0, result.stderr);
  for (const name of ['escape-absolute', 'escape-relative']) {
    const escapedPath = join(output, name);
    if (existsSync(escapedPath)) {
      assert.equal(lstatSync(escapedPath).isSymbolicLink(), false);
    }
    assert.equal(existsSync(join(escapedPath, 'marker.txt')), false);
  }
  assert.equal(readFileSync(join(outside, 'marker.txt'), 'utf8'), 'outside\n');
});

test('keeps tracked symlinks that resolve inside the exported tree', () => {
  const { caseRoot, repo } = createRepository();
  mkdirSync(join(repo, 'zdir'));
  writeFileSync(join(repo, 'zdir', 'nested.txt'), 'nested\n');
  writeFileSync(join(repo, 'z-later.txt'), 'later\n');
  symlinkSync('z-later.txt', join(repo, 'a-file-link'));
  symlinkSync('zdir', join(repo, 'a-dir-link'));
  git(repo, 'add', '.');
  git(repo, ...gitIdentity, 'commit', '-qm', 'tracked inside symlinks');
  const output = join(caseRoot, 'review-tree');

  const result = runScript(repo, 'HEAD', output);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(lstatSync(join(output, 'a-file-link')).isSymbolicLink(), true);
  assert.equal(readFileSync(join(output, 'a-file-link'), 'utf8'), 'later\n');
  assert.equal(readFileSync(join(output, 'a-dir-link', 'nested.txt'), 'utf8'), 'nested\n');
});

test('ignores tracked symlinks omitted from git archive by export-ignore', () => {
  const { caseRoot, repo } = createRepository();
  symlinkSync('tracked.txt', join(repo, 'ignored-link'));
  writeFileSync(join(repo, '.gitattributes'), 'ignored-link export-ignore\n');
  git(repo, 'add', '.gitattributes', 'ignored-link');
  git(repo, ...gitIdentity, 'commit', '-qm', 'export-ignore symlink');
  const output = join(caseRoot, 'review-tree');

  const result = runScript(repo, 'HEAD', output);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(join(output, 'tracked.txt')), true);
  assert.equal(existsSync(join(output, 'ignored-link')), false);
});

test('rejects an output directory inside the source repository', () => {
  const repo = getSharedReadOnlyRepo();
  const output = join(repo, 'review-tree');

  const result = runScript(repo, 'HEAD', output);

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /outside.*repository|repository.*outside/i);
  assert.equal(existsSync(output), false);
});

test('exports without external realpath or GNU-only tar flags', {
  skip: process.platform === 'win32' && 'the extensionless PATH shims need a POSIX command lookup',
}, () => {
  const repo = getSharedReadOnlyRepo();
  const output = join(mkdtempSync(join(testRoot, 'portable-')), 'review-tree');
  const env = { ...process.env, PATH: portablePath() };

  const result = spawnSync('bash', [script, repo, 'HEAD', output], {
    cwd: repo,
    encoding: 'utf8',
    env,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(join(output, 'tracked.txt'), 'utf8'), 'tracked\n');
});

const CODEX_EXEC = '"$SKILL_DIR/../codex-cli/scripts/codex-exec"';

test('runs both reviewer adapters from the exported tree with their approved isolation flags', () => {
  const skill = read('skills/pre-merge-review/SKILL.md');
  const claude = read('skills/pre-merge-review/reviewer-prompts/claude.md');
  const codex = read('skills/pre-merge-review/reviewer-prompts/codex.md');

  const preparationBlock = bashBlocks(skill).find((block) => block.includes('prepare-review-tree'));
  assert.ok(preparationBlock, 'pre-merge skill should invoke the review-tree helper');
  assert.match(preparationBlock, /"\$PROJECT_DIR" "\$REVIEW_REF" "\$REVIEW_ROOT"/);

  const claudeBlock = bashBlocks(claude).find((block) => block.includes('claude -p'));
  assert.ok(claudeBlock, 'pre-merge Claude prompt should document a claude invocation');
  assert.match(claudeBlock, /cd "\$REVIEW_ROOT" && claude -p/);
  assert.match(claudeBlock, /--safe-mode/);
  assert.match(claudeBlock, /--tools "Read,Grep,Glob"/);
  assert.match(claudeBlock, /--strict-mcp-config/);

  const codexBlock = bashBlocks(codex).find((block) => block.includes(CODEX_EXEC));
  assert.ok(codexBlock, 'pre-merge Codex prompt should dispatch through the codex-exec wrapper');
  assert.match(codexBlock, /cd "\$REVIEW_ROOT"[\s\S]*"\$SKILL_DIR\/\.\.\/codex-cli\/scripts\/codex-exec"/);
  assert.match(codexBlock, /-s read-only/);
  assert.match(codexBlock, /--skip-git-repo-check/);
  assert.match(codexBlock, /--ignore-user-config/);
  assert.match(codexBlock, /--ignore-rules/);

  assert.match(skill, /rm -rf -- "\$REVIEW_ROOT"/);
});

test('documents that practical reviewer isolation is not host-wide read confinement', () => {
  assert.match(read('skills/pre-merge-review/SKILL.md'), /not host-wide read confinement/i);
});

test('pre-merge adapters use the selected prompt file on stdin', () => {
  const prompt = read('skills/pre-merge-review/reviewer-prompts/claude.md');
  const codex = read('skills/pre-merge-review/reviewer-prompts/codex.md');
  const blocks = bashBlocks(prompt).filter((block) => block.includes('claude -p'));
  const codexBlocks = bashBlocks(codex).filter((block) => block.includes(CODEX_EXEC));

  assert.ok(blocks.some((block) => /< "\$REVIEW_PROMPT_FILE"/.test(block)));
  for (const block of blocks) {
    assert.doesNotMatch(block, /"\$DIFF_AND_CONTEXT"/);
    assert.doesNotMatch(block, /IFS= read -r -d '' DIFF_AND_CONTEXT/);
  }
  assert.ok(codexBlocks.some((block) => /cat "\$REVIEW_PROMPT_FILE" \| "\$SKILL_DIR\/\.\.\/codex-cli\/scripts\/codex-exec"/.test(block)));
  for (const block of codexBlocks) {
    assert.doesNotMatch(block, /echo "\$ADVERSARIAL_PROMPT_WITH_DIFF"/);
  }
});

test('pre-merge payload construction includes the complete diff, stat, and commit log', () => {
  const skill = read('skills/pre-merge-review/SKILL.md');
  const prompt = read('skills/pre-merge-review/reviewer-prompts/claude.md');
  const codex = read('skills/pre-merge-review/reviewer-prompts/codex.md');

  assert.match(skill, /REVIEW_REF=\$\(git rev-parse HEAD\)/);
  assert.match(skill, /DIFF=\$\(git diff "\$BASE_SHA"\.\."\$REVIEW_REF"/);
  assert.match(skill, /FILE_STAT=\$\(git diff --stat/);
  assert.match(skill, /COMMIT_LOG=\$\(git log --oneline/);
  assert.match(prompt, /Diff:\n\$DIFF/);
  assert.match(codex, /\$FILE_STAT[\s\S]*?\$COMMIT_LOG[\s\S]*?\$DIFF/);
});

test('reviewer prompts write and validate the output files, and the skill does not validate them again', () => {
  const skill = read('skills/pre-merge-review/SKILL.md');
  assert.doesNotMatch(skill, /validate-review-output" "\$OUT_DIR/);

  for (const rel of PRE_MERGE_REVIEWER_PROMPTS) {
    const prompt = read(rel);
    const written = [...prompt.matchAll(/[^2]> "\$OUT_DIR\/([^"]+\.json)"/g)].map((match) => match[1]);
    assert.ok(written.length > 0, `${rel} should redirect reviewer output into $OUT_DIR`);
    assert.match(prompt, /validate-review-output" "\$OUT_DIR\/reviewer-output-\$PASS\.json"/, `${rel} should validate each pass`);
    for (const name of written) {
      assert.match(name, /^reviewer-(output|normalized)-\$PASS\.json$/, `${rel} writes ${name}`);
    }
    assert.match(prompt, /^PASS=general$/m, `${rel} should name the general pass`);
    assert.match(prompt, /^PASS=security$/m, `${rel} should name the security pass`);
    assert.doesNotMatch(prompt, /(claude|codex)-output/, `${rel} should use the shared output names`);
  }
});

test('reviewer output survives until the skill has parsed both passes', () => {
  const skill = read('skills/pre-merge-review/SKILL.md');
  const preparationBlock = bashBlocks(skill).find((block) => block.includes('prepare-review-tree'));
  assert.match(preparationBlock, /^OUT_DIR=\$\(mktemp -d /m);
  assert.match(skill, /rm -rf -- "\$REVIEW_ROOT" "\$OUT_DIR"/);

  for (const rel of PRE_MERGE_REVIEWER_PROMPTS) {
    for (const block of bashBlocks(read(rel))) {
      assert.doesNotMatch(block, /\btrap\b/, `${rel} should leave cleanup to the skill`);
      assert.doesNotMatch(block, /^OUT_DIR=/m, `${rel} should reuse the skill's $OUT_DIR for both passes`);
    }
  }
});

test('reviewer failures map to the environment blocker, never to the test-failure blocker', () => {
  const step3 = section(read('skills/pre-merge-review/SKILL.md'), '### Step 3: Run and parse each pass');
  assert.match(step3, /schema violation \/ malformed output\) maps to blocker taxonomy #1/i);

  for (const rel of PRE_MERGE_REVIEWER_PROMPTS) {
    const errors = section(read(rel), '## Error handling');
    assert.match(errors, /blocker #1/i, `${rel} must map generic failures to blocker #1`);
    assert.doesNotMatch(errors, /\|[^|\n]*#5[^|\n]*\|/, `${rel}: blocker #5 means test failures that do not converge`);
  }
});

test('a failed review call gets one retry for the whole campaign, and a valid result gets none', t => {
  const dir = mkdtempSync(join(tmpdir(), 'retry-'));
  t.after(() => removeTree(dir));
  const reserve = (...args) => spawnSync(process.execPath,
    [join(repositoryRoot, 'skills/pre-merge-review/scripts/reserve-pass.mjs'), dir, ...args],
    { encoding: 'utf8' }).status;
  const result = pass => join(dir, `reviewer-normalized-${pass}.json`);
  assert.notEqual(reserve('general', 'abc', '--retry'), 0);
  assert.equal(reserve('general', 'abc'), 0);
  writeFileSync(result('general'), '');
  writeFileSync(join(dir, 'reviewer-stderr-general.log'), '429');
  assert.notEqual(reserve('general', 'def', '--retry'), 0);
  assert.equal(reserve('general', 'abc', '--retry'), 0);
  assert.equal(readFileSync(join(dir, 'first-reviewer-stderr-general.log'), 'utf8'), '429');
  writeFileSync(result('general'), '{"review_completed":true}');
  assert.notEqual(reserve('general', 'abc', '--retry'), 0);
  assert.equal(reserve('security', 'abc'), 0);
  assert.notEqual(reserve('security', 'abc', '--retry'), 0);
});

test('a resumed review cannot repeat a pass or switch the tested commit', t => {
  const dir = mkdtempSync(join(tmpdir(), 'pass-'));
  t.after(() => removeTree(dir));
  const reserve = (pass, commit = 'abc') => spawnSync(process.execPath,
    [join(repositoryRoot, 'skills/pre-merge-review/scripts/reserve-pass.mjs'), dir, pass, commit],
    { encoding: 'utf8' });
  assert.notEqual(reserve('security').status, 0);
  assert.equal(reserve('general').status, 0);
  assert.notEqual(reserve('general').status, 0);
  assert.notEqual(reserve('security').status, 0);
  writeFileSync(join(dir, 'reviewer-normalized-general.json'), '{"review_completed":true}');
  assert.notEqual(reserve('security', 'def').status, 0);
  assert.equal(reserve('security').status, 0);
  assert.notEqual(reserve('security').status, 0);
  for (const rel of PRE_MERGE_REVIEWER_PROMPTS) assert.match(read(rel), /reserve-pass\.mjs/);
});
