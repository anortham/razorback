import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { removeTree } from './helpers/git-fixture.mjs';
import assert from 'node:assert/strict';
import { read, readJson, root } from './helpers/repo.mjs';

const WORKFLOW = '.github/workflows/test.yml';

test('CI workflow file exists', () => {
  assert.equal(
    fs.existsSync(path.join(root, WORKFLOW)),
    true,
    `${WORKFLOW} must exist so tests and the version audit run in CI`
  );
});

test('CI workflow triggers on push to main, v* tags, and pull requests', () => {
  const workflow = read(WORKFLOW);

  assert.match(workflow, /^on:$/m, 'workflow must declare an `on:` trigger block');
  assert.match(workflow, /^\s+push:$/m, 'workflow must trigger on push');
  assert.match(workflow, /branches:\s*\[\s*main\s*\]/, 'push must be scoped to the main branch');
  assert.match(workflow, /tags:\s*\[\s*'v\*'\s*\]/, "push must include the 'v*' tag pattern");
  assert.match(workflow, /^\s+pull_request:$/m, 'workflow must trigger on pull_request');
});

test('CI workflow checks out the repo and sets up Node 22', () => {
  const workflow = read(WORKFLOW);

  assert.match(workflow, /uses:\s*actions\/checkout@v4/, 'workflow must check out the repo');
  assert.match(workflow, /uses:\s*actions\/setup-node@v4/, 'workflow must set up Node');
  assert.match(workflow, /node-version:\s*'22'/, 'workflow must pin Node 22');
});

test('CI workflow runs the suite on Linux and Windows through bash', () => {
  const workflow = read(WORKFLOW);

  assert.match(workflow, /os:\s*\[\s*ubuntu-latest,\s*windows-latest\s*\]/, 'the matrix must cover Linux and Windows');
  assert.match(workflow, /runs-on:\s*\$\{\{\s*matrix\.os\s*\}\}/, 'the job must run on each matrix OS');
  assert.match(workflow, /fail-fast:\s*false/, 'a failure on one OS must not hide the result of the other');
  assert.match(workflow, /defaults:\n\s+run:\n\s+shell:\s*bash/, 'steps must run in bash so the Windows job uses Git Bash');
});

test('CI workflow runs the full test suite', () => {
  const workflow = read(WORKFLOW);
  assert.match(workflow, /run:\s*npm test$/m, 'workflow must run `npm test`');
});

test('CI workflow runs the version audit', () => {
  const workflow = read(WORKFLOW);
  assert.match(
    workflow,
    /run:\s*\.\/scripts\/bump-version\.sh --audit$/m,
    'workflow must run `./scripts/bump-version.sh --audit` to detect version drift'
  );
});

test('CI workflow gates v* tags on the tag matching the manifest version', () => {
  const workflow = read(WORKFLOW);

  // The audit only proves the manifests agree with each other. It cannot catch
  // the case where every manifest is stale together, so tag runs must also
  // compare the tag name against the shared manifest version.
  assert.match(
    workflow,
    /if:\s*github\.ref_type == 'tag'/,
    'the tag-version gate must be guarded by `if: github.ref_type == \'tag\'`'
  );

  // Scope the command assertion to the gate step itself, so a matching command
  // elsewhere in the workflow could never satisfy this test.
  const gateStep = workflow.slice(workflow.indexOf("if: github.ref_type == 'tag'"));
  assert.match(
    gateStep,
    /run:\s*\.\/scripts\/bump-version\.sh --check "\$\{GITHUB_REF_NAME#v\}"$/m,
    'the tag gate must run `--check "${GITHUB_REF_NAME#v}"` so every declared manifest is pinned to the tag'
  );
});

test('package.json exposes a test script that runs the node:test suite', () => {
  const pkg = readJson('package.json');

  assert.equal(
    typeof pkg.scripts?.test,
    'string',
    'package.json must define a `test` script so CI and contributors can run `npm test`'
  );
  assert.equal(pkg.scripts.test, 'node scripts/run-tests.mjs');
  assert.match(read('scripts/run-tests.mjs'), /tests\/\*\.test\.mjs/);
});

test('the test runner finds Git Bash and forwards test failures', t => {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'test runner '));
  t.after(() => removeTree(dir));
  const file = path.join(dir, 'probe.test.mjs');
  fs.writeFileSync(file, `
    import { execFileSync } from 'node:child_process';
    import test from 'node:test';
    test('shell probe', () => {
      const system = execFileSync('bash', ['-c', 'uname -s'], {encoding: 'utf8'});
      if (process.platform === 'win32' && !/^MINGW|^MSYS/.test(system)) throw Error(system);
      throw Error('shell probe reached');
    });
  `);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['scripts/run-tests.mjs', file], { cwd: root, env, encoding: 'utf8' });
  assert.match(result.stdout, /shell probe reached/, result.stderr);
  assert.equal(result.status, 1);
});
