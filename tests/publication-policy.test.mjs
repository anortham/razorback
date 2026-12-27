import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { read, root } from './helpers/repo.mjs';

const POLICY = 'skills/using-razorback/references/publication-policy.md';
const FINISH = 'skills/finishing-a-development-branch/SKILL.md';
const AFTER_MERGE = 'skills/finishing-a-development-branch/references/after-merge.md';

test('the policy reference defines each entry and never infers permission', () => {
  const policy = read(POLICY);
  for (const entry of ['push', 'pr', 'merge-when-green', 'cleanup', 'release']) assert.match(policy, new RegExp(`^- ${entry}: `, 'm'), entry);
  assert.match(policy, /An entry that neither file answers means `ask`/);
  assert.match(policy, /Never infer permission/);
  assert.match(policy, /Read the project's section from the base branch/);
});

test('every skill that asks for publication authority reads the policy first', () => {
  for (const path of [FINISH, 'skills/writing-plans/SKILL.md', 'skills/brainstorming/SKILL.md', 'skills/using-razorback/SKILL.md']) {
    assert.match(read(path), /references\/publication-policy\.md/, path);
  }
});

test('a policy in the user global instructions counts, and a stricter project entry wins', () => {
  const policy = read(POLICY);
  assert.match(policy, /The user can keep the same section in their global instruction file/);
  assert.match(policy, /the stricter value wins/);
  for (const path of [FINISH, 'skills/writing-plans/SKILL.md', 'skills/brainstorming/SKILL.md', 'skills/using-razorback/SKILL.md', 'skills/using-razorback/references/session-start.md']) {
    assert.match(read(path), /`## Publication policy` in the project or global instructions/, path);
  }
});

test('one question covers push, PR, merge when green, and cleanup', () => {
  for (const path of [POLICY, 'skills/writing-plans/SKILL.md', 'skills/brainstorming/SKILL.md']) {
    assert.match(read(path), /may I push the branch and open the PR when the run is done\? May I also merge it when the checks are green, and then remove the branch and worktree\?/, path);
  }
  for (const field of ['merge_authority', 'cleanup_authority']) {
    assert.match(read('skills/writing-plans/SKILL.md'), new RegExp(`${field}: authorized \\| missing \\| declined`), field);
    assert.match(read(FINISH), new RegExp(field), field);
  }
});

test('the plan header carries every publication answer to the run', () => {
  for (const label of ['Push', 'PR', 'Merge', 'Cleanup']) {
    assert.match(read('skills/writing-plans/task-templates.md'), new RegExp(`^\\*\\*${label} authority:\\*\\* \\[authorized \\| missing \\| declined`, 'm'), label);
  }
  assert.match(read('skills/writing-plans/SKILL.md'), /Write the push, PR, merge, and cleanup answers and the reviewer choice into the plan header/);
  assert.match(read('skills/executing-plans/SKILL.md'), /authority ledger \(`local_commit_authority`, `push_authority`, `pr_authority`, `merge_authority`, `cleanup_authority`\)/);
});

test('a merge needs recorded authority, a Complete run, green checks, and the verified head', () => {
  const finish = read(FINISH);
  assert.match(finish, /Never merge the PR or target branch[^\n]*unless `merge_authority` is authorized/);
  assert.match(finish, /### Step 6a: Merge when authorized/);
  assert.match(finish, /only a `Complete` run/);
  assert.match(finish, /--match-head-commit/);
});

test('the finish skill has an after-merge step that runs the cleanup script', () => {
  const finish = read(FINISH);
  assert.match(finish, /^## After the merge$/m);
  assert.match(finish, /references\/after-merge\.md/);
  const details = read(AFTER_MERGE);
  assert.match(details, /node "\$SKILL_DIR\/scripts\/after-merge\.mjs"/);
  assert.match(details, /--apply/);
  assert.match(details, /A notice alone is not permission/);
  assert.ok(existsSync(join(root, 'skills/finishing-a-development-branch/scripts/after-merge.mjs')));
});

test('the provenance rule allows the cleanup script to remove a merged, clean worktree at any path', () => {
  assert.match(read('skills/using-razorback/references/source-control-hygiene.md'), /`after-merge\.mjs`[^\n]*any linked worktree/);
});
