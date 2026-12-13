import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEnvironment, readClientSdkVersion } from '../scripts/run-toolkit-integration.mjs';
import { initRepository, removeTree } from './helpers/git-fixture.mjs';
import { readJson, root } from './helpers/repo.mjs';

const runner = join(root, 'scripts', 'run-toolkit-integration.mjs');
const integrationConfig = process.env.RAZORBACK_TOOLKIT_INTEGRATION_CONFIG;
const testRoot = mkdtempSync(join(tmpdir(), 'razorback-toolkit-integration-tests-'));
const fixtureEnvironment = createEnvironment(join(testRoot, 'git-setup')).environment;

test.after(() => removeTree(testRoot));

function run(args, timeout = 5000, env = process.env) {
  return spawnSync(process.execPath, [runner, ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout,
    env,
  });
}

function createSourceRoot(name) {
  const sourceRoot = join(testRoot, name);
  mkdirSync(sourceRoot, { recursive: true });
  initRepository(sourceRoot, {
    config: { 'user.name': 'Toolkit integration test', 'user.email': 'toolkit-integration@example.invalid' },
    env: fixtureEnvironment,
  });
  writeFileSync(join(sourceRoot, 'source.txt'), 'tracked source\n');
  execFileSync('git', ['add', 'source.txt'], { cwd: sourceRoot, stdio: 'ignore', env: fixtureEnvironment });
  execFileSync('git', ['commit', '-q', '-m', 'source'], { cwd: sourceRoot, stdio: 'ignore', env: fixtureEnvironment });
  return sourceRoot;
}

let sharedSourceRoot;
function getSharedSourceRoot() {
  if (!sharedSourceRoot) sharedSourceRoot = createSourceRoot('shared-source');
  return sharedSourceRoot;
}

function writeConfig(name, goldfish) {
  const configPath = join(testRoot, `${name}.json`);
  writeFileSync(configPath, JSON.stringify({ goldfish }));
  return configPath;
}

function sourceRecord(sourceRoot, command = process.execPath, args = []) {
  return { source_root: sourceRoot, command, args };
}

test('explicit integration requires a config path and reports usage', () => {
  const result = run([]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--config <absolute-path>/);
  assert.doesNotMatch(result.stdout + result.stderr, /GOLDFISH_HOME|HOME=/);
});

test('explicit integration rejects a missing config without a successful skip', () => {
  const result = run(['--config', join(tmpdir(), 'razorback-missing-toolkit-config.json')]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /Cannot read integration config/);
  assert.doesNotMatch(result.stdout + result.stderr, /mcpServers|GOLDFISH_HOME/);
});

test('explicit integration does not print config values or execute a configured shell', () => {
  const configPath = join(testRoot, 'config.json');
  const sentinel = 'integration-config-secret-sentinel';
  writeFileSync(configPath, JSON.stringify({
    goldfish: { source_root: `/missing/${sentinel}`, command: '/bin/sh', args: ['-c', `touch /tmp/${sentinel}`] },
  }));
  const result = run(['--config', configPath]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /must be an executable, not a shell/);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(sentinel));
});

test('explicit integration rejects a shell executable reached through a symlink', { skip: process.platform === 'win32' }, () => {
  const goldfishRoot = getSharedSourceRoot();
  const shellAlias = join(testRoot, 'shell-alias');
  const sideEffect = join(testRoot, 'shell-alias-side-effect');
  symlinkSync('/bin/sh', shellAlias);
  const configPath = writeConfig(
    'shell-alias',
    sourceRecord(goldfishRoot, shellAlias, ['-c', 'touch "$1"', 'sh', sideEffect]),
  );
  const result = run(['--config', configPath]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /must be an executable, not a shell/);
  assert.equal(existsSync(sideEffect), false);
});

test('explicit integration rejects invalid record shapes before launching commands', () => {
  const sourceRoot = getSharedSourceRoot();
  const configPath = writeConfig(
    'invalid-record',
    { ...sourceRecord(sourceRoot), args: 'not-an-argument-array' },
  );
  const result = run(['--config', configPath]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /invalid goldfish record/);
});

test('explicit integration reports an unavailable executable without printing config values', () => {
  const sourceRoot = getSharedSourceRoot();
  const sentinel = 'missing-executable-secret-sentinel';
  const configPath = writeConfig(
    'missing-executable',
    sourceRecord(sourceRoot, join(testRoot, sentinel)),
  );
  const result = run(['--config', configPath]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /source root or executable is unavailable/);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(sentinel));
});

test('explicit integration reports a missing source root without printing its path', () => {
  const sentinel = 'missing-source-secret-sentinel';
  const configPath = writeConfig(
    'missing-source-root',
    sourceRecord(join(testRoot, sentinel)),
  );
  const result = run(['--config', configPath]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /source root or executable is unavailable/);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(sentinel));
});

test('explicit integration requires clean source revisions before starting services', () => {
  const goldfishRoot = createSourceRoot('dirty-goldfish-source');
  writeFileSync(join(goldfishRoot, 'source.txt'), 'uncommitted\n');
  const configPath = writeConfig(
    'dirty-source',
    sourceRecord(goldfishRoot),
  );
  const inherited = { ...process.env, GIT_DIR: join(testRoot, 'nonexistent-global-git-dir') };
  const result = run(['--config', configPath], 5000, inherited);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /goldfish source_root must have a clean working tree/);
});

test('server environment replaces inherited home and secret values with temporary values', () => {
  const tempRoot = join(testRoot, 'environment');
  const sourceRoot = getSharedSourceRoot();
  const originalSecret = process.env.RAZORBACK_INTEGRATION_SECRET;
  process.env.RAZORBACK_INTEGRATION_SECRET = 'toolkit-env-secret-sentinel';
  try {
    const { environment, home, temp } = createEnvironment(tempRoot, [sourceRecord(sourceRoot)]);
    const probe = spawnSync(process.execPath, [
      '-e',
      'process.stdout.write(JSON.stringify({ secret: process.env.RAZORBACK_INTEGRATION_SECRET ?? null, home: process.env.HOME, path: process.env.PATH }))',
    ], { encoding: 'utf8', env: environment, timeout: 5000 });
    const observed = JSON.parse(probe.stdout);

    assert.equal(probe.status, 0);
    assert.equal(observed.secret, null);
    assert.equal(observed.home, home);
    assert.equal(environment.TMPDIR, temp);
    assert.doesNotMatch(observed.path, /toolkit-env-secret-sentinel/);
  } finally {
    if (originalSecret === undefined) delete process.env.RAZORBACK_INTEGRATION_SECRET;
    else process.env.RAZORBACK_INTEGRATION_SECRET = originalSecret;
  }
});

test('integration report version matches the exact installed SDK pin', () => {
  const manifest = readJson('package.json');

  assert.equal(readClientSdkVersion(), manifest.devDependencies['@modelcontextprotocol/client']);
});

test('integration transport receives command arguments directly in a scrubbed temporary environment', () => {
  const goldfishRoot = getSharedSourceRoot();
  const argvProbe = join(testRoot, 'argv-probe.mjs');
  const capturePath = join(testRoot, 'argv-capture.json');
  writeFileSync(argvProbe, [
    "import { writeFileSync } from 'node:fs';",
    "writeFileSync(process.argv[2], JSON.stringify({ args: process.argv.slice(3), home: process.env.HOME, secret: process.env.RAZORBACK_INTEGRATION_SECRET ?? null, temp: process.env.TMPDIR }));",
  ].join('\n'));
  const secretName = 'RAZORBACK_INTEGRATION_SECRET';
  const inherited = { ...process.env, [secretName]: 'direct-argv-secret-sentinel' };
  const configPath = writeConfig(
    'direct-argv',
    sourceRecord(goldfishRoot, process.execPath, [argvProbe, capturePath, 'argument with spaces', '--plain-argv']),
  );
  const result = run(['--config', configPath], 45000, inherited);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Goldfish MCP server could not be reached/);
  const captured = JSON.parse(readFileSync(capturePath, 'utf8'));
  assert.deepEqual(captured.args, ['argument with spaces', '--plain-argv']);
  assert.equal(captured.secret, null);
  assert.match(captured.home, /razorback-toolkit-integration-/);
  assert.match(captured.temp, /razorback-toolkit-integration-/);
  assert.doesNotMatch(result.stdout + result.stderr, /direct-argv-secret-sentinel/);
});

test('real Goldfish integration runs only with explicit config', {
  skip: integrationConfig ? false : 'external integration skipped: set RAZORBACK_TOOLKIT_INTEGRATION_CONFIG to an explicit local config',
}, () => {
  const result = run(['--config', integrationConfig], 120000);

  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.schema_version, 1);
  assert.equal(report.status, 'pass');
  assert.match(report.sources.goldfish.revision, /^[0-9a-f]{40}$/);
});
