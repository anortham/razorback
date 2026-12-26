import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { delimiter, dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const EXECUTORS = ['skills/executing-plans/SKILL.md', 'skills/subagent-driven-development/SKILL.md'];
const FINISH = 'skills/finishing-a-development-branch/SKILL.md';

test('the run status comes from evidence and a gap can never be Complete', () => {
  const finish = read(FINISH);
  assert.match(finish, /Status comes from evidence, not from PR creation/);
  assert.match(finish, /\| A task or acceptance criterion is not met, a real Critical or Important finding is open \([^)]*critical or high[^)]*\), or a required check outside the gate did not run \| `Partial` \|/);
  assert.match(finish, /Never report `Complete` with an unmet criterion/);
  assert.doesNotMatch(finish, /Rungs 1–2 end `Complete`/);
  assert.match(read('skills/finishing-a-development-branch/morning-report-template.md'), /## Not done\n[\s\S]*## What shipped/);
});

test('a declined push ends the run without another question', () => {
  const finish = read(FINISH);
  assert.match(finish, /\*\*Push declined at approval\*\* → skip Steps 5 and 6[^\n]*Do not ask/);
  assert.match(read('skills/writing-plans/SKILL.md'), /push_authority: authorized \| missing \| declined/);
});

test('a Blocked run is never pushed, and an unanswered PR question does not reopen a declined push', () => {
  const finish = read(FINISH);
  assert.match(finish, /\*\*Status `Blocked`\*\* → skip Steps 5 and 6, whatever the authority/);
  assert.match(finish, /\| The branch gate or one of its scopes \(security, specialist\) fails or cannot run/);
  assert.match(finish, /\| Push authority is `missing`, or push is authorized and PR authority is `missing` \|/);
});

test('every PR command names the base branch', () => {
  for (const path of [FINISH, 'skills/finishing-a-development-branch/references/interactive-mode.md']) {
    for (const [command] of read(path).matchAll(/gh pr create --title[^\n]*/g)) assert.fail(`${path}: ${command}`);
  }
});

test('the branch gate runs once, after the external review', () => {
  for (const path of EXECUTORS) {
    const skill = read(path);
    assert.match(skill, /Do not run the branch gate here: it runs once/, path);
    assert.doesNotMatch(skill, /ensure a passing `branch-gate` ledger entry/, path);
  }
  const review = read('skills/pre-merge-review/SKILL.md');
  assert.match(review, /The branch gate is not a pre-condition/);
  assert.match(review, /Do not run the branch gate here: the finish skill runs it once/);
  assert.doesNotMatch(review, /Re-run the branch-gate scope/);
});

test('a plan names its base branch and the finish skill uses it', () => {
  assert.match(read('skills/writing-plans/task-templates.md'), /^\*\*Base branch:\*\*/m);
  assert.match(read(FINISH), /PLAN_BASE to the plan's `\*\*Base branch:\*\*`/);
  assert.match(read('skills/pre-merge-review/SKILL.md'), /PLAN_BASE from the plan's `\*\*Base branch:\*\*`/);
});

test('a blocker stops its task, not the run', () => {
  for (const path of EXECUTORS) {
    assert.match(read(path), /A blocker stops that task and its dependents\. Finish the other tasks, then run the finish step\./, path);
    assert.match(read(path), /The branch gate must run on a clean tree/, path);
  }
});

test('review results never claim an issue that was not filed', () => {
  for (const path of ['skills/pre-merge-review/SKILL.md', 'skills/pre-merge-review/verification-protocol.md']) {
    assert.doesNotMatch(read(path), /filed as follow-up/i, path);
  }
});

test('a design goes to another provider only when a second model was asked for', () => {
  assert.match(read('skills/brainstorming/SKILL.md'), /Do not send the design to another provider on your own/);
  assert.match(read('skills/cross-model-convergence/SKILL.md'), /Only when the user or the project instructions asked for a second model/);
});

test('CLI recipes keep stderr so a failed call shows its cause', () => {
  for (const path of ['skills/codex-cli/SKILL.md', 'skills/claude-cli/SKILL.md']) {
    const skill = read(path);
    assert.doesNotMatch(skill, /2>\/dev\/null/, path);
    assert.match(skill, /2>"\$ERR_FILE"/, path);
  }
  assert.doesNotMatch(read('skills/codex-cli/SKILL.md'), /review --uncommitted --ephemeral/);
});

test('work with no plan file finishes with a plain PR', () => {
  assert.match(read(FINISH), /No plan file, and not invoked directly by the user[^\n]*→ \*\*Plain finish\*\*[^\n]*if declined, keep the branch local/);
});

test('the second-opinion recipes show the cause of a failed or empty call', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'razorback-recipe-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'scripts'));
  for (const name of ['scripts/codex-exec', 'claude']) {
    writeFileSync(join(dir, name), '#!/usr/bin/env bash\nprintf "%s" "$FAKE_OUT"\necho "cause: no login" >&2\nexit "$FAKE_RC"\n');
    chmodSync(join(dir, name), 0o755);
  }
  const posix = (path) => path.replaceAll('\\', '/');
  const payload = posix(join(dir, 'payload'));
  for (const cli of ['codex', 'claude']) {
    const section = read(`skills/${cli}-cli/SKILL.md`).split('## Second Opinion')[1];
    const recipe = section.match(/```bash\n([\s\S]*?)```/)[1].replaceAll('/path/to/project', posix(dir));
    for (const [out, rc, shown] of [['', '1', true], ['', '0', true], ['fine', '0', false]]) {
      writeFileSync(payload, 'hello');
      const result = spawnSync('bash', ['-c', `set -u; SKILL_DIR='${posix(dir)}'; PAYLOAD_FILE='${payload}'; REDACTED_PAYLOAD_FILE='${payload}'; REDACTED_PROMPT=hello\n${recipe}`], {
        encoding: 'utf8', env: { ...process.env, PATH: dir + delimiter + process.env.PATH, FAKE_OUT: out, FAKE_RC: rc },
      });
      assert.equal(result.stderr.includes('cause: no login'), shown, `${cli} out=${out} rc=${rc}: ${result.stderr}`);
      assert.equal(result.stdout.trim(), out);
    }
  }
});

test('every bash block in the reviewer CLI skills parses', () => {
  for (const cli of ['codex', 'claude', 'grok', 'agy']) {
    const path = `skills/${cli}-cli/SKILL.md`;
    for (const [, block] of read(path).matchAll(/```bash\n([\s\S]*?)```/g)) {
      const result = spawnSync('bash', ['-n'], { input: block, encoding: 'utf8' });
      assert.equal(result.status, 0, `${path}: ${result.stderr}\n${block}`);
    }
  }
});

test('source control is reconciled before the gate, so the gate runs once on the final tree', () => {
  assert.match(read(FINISH), /### Step 1: Verify branch gate\n\nRun Steps 2 and 2a first/);
  assert.match(read('skills/subagent-driven-development/SKILL.md'), /\*\*Lead tick \(`serial-worker-commit`\):\*\*/);
});

test('a chosen reviewer always gets a plan run, because Plain finish has no review step', () => {
  assert.match(read('skills/brainstorming/SKILL.md'), /or the user chose a pre-merge reviewer, because only a plan run calls the reviewer/);
});

test('parallel fix workers do not share the index', () => {
  assert.match(read('skills/pre-merge-review/fix-dispatch-prompt.md'), /parallel-lead-commit: do not run `git add` or `git commit`/);
});

test('a review blocked by an unavailable reviewer can run again after the user fixes the cause', () => {
  assert.match(read('skills/using-razorback/references/run-recovery.md'), /gets one new campaign when the user asks to resume/);
});
