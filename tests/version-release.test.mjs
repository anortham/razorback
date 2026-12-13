import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { bumpVersion as bump, bumpVersionWithCrlfJq, copyBumpVersionFiles, requiresJq } from './helpers/bump-version-fixture.mjs';
import { git as runGit, identityFlags, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { root } from './helpers/repo.mjs';

const gitIdentity = identityFlags('Test', 'test@example.com');

function git(dir, ...args) {
  return runGit(dir, ...gitIdentity, ...args);
}

function release(dir, version, extra = { body: '', bullets: [] }) {
  for (const subject of extra.bullets ?? []) {
    fs.appendFileSync(path.join(dir, 'work.txt'), `${subject}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', subject);
  }
  bump(dir, version);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', `release: ${version} ${extra.title ?? 'a release'}${extra.body ? `\n\n${extra.body}` : ''}`);
  git(dir, 'tag', `v${version}`);
}

// A throwaway repo carrying the script, its config, and the declared manifests,
// so the release path can be driven against real tags without touching origin.
function makeFixture() {
  const dir = copyBumpVersionFiles('razorback-release-');

  initRepository(dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'initial');

  release(dir, '1.0.0', { title: 'first release' });
  release(dir, '1.1.0', {
    title: 'second release',
    body: 'Adds the thing everyone asked for.\n\nClaude-Session: https://example.invalid/session\nCo-Authored-By: Nobody <nobody@example.invalid>',
    bullets: ['feat: add a thing', 'chore: record checkpoint', 'fix: correct the thing'],
  });

  return dir;
}

let sharedDir;
function sharedFixture() {
  if (!sharedDir) sharedDir = makeFixture();
  return sharedDir;
}

let cachedDryRun110;
function dryRun110() {
  if (!cachedDryRun110) {
    cachedDryRun110 = bump(sharedFixture(), '--release', '1.1.0', '--dry-run');
  }
  return cachedDryRun110;
}

test.after(() => {
  if (sharedDir) removeTree(sharedDir);
});

test('--release --dry-run titles the release from the release commit subject', requiresJq, () => {
  const result = dryRun110();
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /title:\s+v1\.1\.0 — second release/);
});

test('--release --dry-run publishes nothing', requiresJq, () => {
  const result = dryRun110();
  assert.match(result.stdout, /DRY RUN — nothing published/);
});

test('--release notes carry the release commit body without its trailers', requiresJq, () => {
  const result = dryRun110();
  assert.match(result.stdout, /Adds the thing everyone asked for\./);
  assert.doesNotMatch(result.stdout, /Claude-Session:/);
  assert.doesNotMatch(result.stdout, /Co-Authored-By:/);
});

test('--release notes list the commits since the previous tag, oldest first', requiresJq, () => {
  const result = dryRun110();
  const feature = result.stdout.indexOf('- feat: add a thing');
  const fix = result.stdout.indexOf('- fix: correct the thing');
  assert.notEqual(feature, -1, `stdout:\n${result.stdout}`);
  assert.notEqual(fix, -1, `stdout:\n${result.stdout}`);
  assert.ok(feature < fix, `commits must run oldest first; stdout:\n${result.stdout}`);
});

test('--release notes drop the release commit and the configured noise subjects', requiresJq, () => {
  const result = dryRun110();
  assert.doesNotMatch(result.stdout, /- release: 1\.1\.0/);
  assert.doesNotMatch(result.stdout, /- chore: record checkpoint/);
});

const posixShim = {
  skip: requiresJq.skip || (process.platform === 'win32' && 'the extensionless PATH shim needs a POSIX command lookup; jq.exe gives CRLF here without it'),
};

test('--release reads the config the same when jq ends lines with CRLF', posixShim, () => {
  const result = bumpVersionWithCrlfJq(sharedFixture(), '--release', '1.1.0', '--dry-run');
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.doesNotMatch(result.stdout, /\r/, 'a carriage return from jq reached the output');
  assert.doesNotMatch(result.stdout, /- chore: record checkpoint/);
  assert.match(result.stdout, /- feat: add a thing/);
});

test('a version bump writes LF manifests when jq ends lines with CRLF', posixShim, (t) => {
  const dir = makeFixture();
  t.after(() => removeTree(dir));

  const result = bumpVersionWithCrlfJq(dir, '1.2.0');
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  const manifest = fs.readFileSync(path.join(dir, 'package.json'), 'utf8');
  assert.doesNotMatch(manifest, /\r/);
  assert.equal(JSON.parse(manifest).version, '1.2.0');
});

test('--release notes stop at the previous tag', requiresJq, () => {
  const result = dryRun110();
  assert.doesNotMatch(result.stdout, /- release: 1\.0\.0/);
  assert.doesNotMatch(result.stdout, /first release/);
});

test('--release defaults to the version the manifests declare', requiresJq, () => {
  const result = bump(sharedFixture(), '--release', '--dry-run');
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /tag:\s+v1\.1\.0/);
});

test('--release exits non-zero when the tag does not exist', requiresJq, () => {
  const result = bump(sharedFixture(), '--release', '9.9.9', '--dry-run');
  assert.notEqual(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /tag v9\.9\.9 does not exist/);
});

// The guard reads the manifests inside the tag, not the working tree, so a
// stale-but-consistent checkout cannot be released under someone else's tag.
test('--release exits non-zero when the tagged commit declares another version', requiresJq, (t) => {
  const dir = makeFixture();
  t.after(() => removeTree(dir));

  git(dir, 'tag', 'v2.0.0');

  const result = bump(dir, '--release', '2.0.0', '--dry-run');
  assert.notEqual(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /does not declare version 2\.0\.0/);
});

test('--release --notes-file publishes the given notes verbatim', requiresJq, (t) => {
  const notesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'razorback-release-notes-'));
  t.after(() => removeTree(notesDir));

  const notes = path.join(notesDir, 'notes.md');
  fs.writeFileSync(notes, 'Hand-written notes for this release.\n');

  const result = bump(sharedFixture(), '--release', '1.1.0', '--dry-run', '--notes-file', notes);
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /Hand-written notes for this release\./);
  assert.doesNotMatch(result.stdout, /- feat: add a thing/);
  assert.equal(fs.existsSync(notes), true, 'a supplied notes file must survive the run');
});

test('--release works when the config declares no excluded subjects', requiresJq, (t) => {
  const dir = makeFixture();
  t.after(() => removeTree(dir));

  const configPath = path.join(dir, '.version-bump.json');
  const fixtureConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  delete fixtureConfig.release;
  fs.writeFileSync(configPath, `${JSON.stringify(fixtureConfig, null, 2)}\n`);

  const result = bump(dir, '--release', '1.1.0', '--dry-run');
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /- chore: record checkpoint/);
});

test('--release rejects an unknown flag', requiresJq, () => {
  const result = bump(sharedFixture(), '--release', '--bogus');
  assert.notEqual(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /unknown --release flag/);
});

test('--help documents the release step', () => {
  const result = spawnSync('bash', [path.join(root, 'scripts/bump-version.sh'), '--help'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `stdout:\n${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /--release/);
  assert.match(result.stdout, /--dry-run/);
  assert.match(result.stdout, /--notes-file/);
});
