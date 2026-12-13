import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CliError, grade as evalGrade, prepare as evalPrepare } from '../scripts/workflow-eval.mjs';
import { git as runGit, initRepository, removeTree } from './helpers/git-fixture.mjs';
import { root } from './helpers/repo.mjs';

const cli = join(root, 'scripts', 'workflow-eval.mjs');
const fixtureRoot = join(root, 'tests', 'fixtures', 'workflow-eval');
const testRoot = mkdtempSync(join(tmpdir(), 'razorback-workflow-eval-'));
const validDecisions = readJson(join(fixtureRoot, 'valid-decisions.json'));

test.after(() => removeTree(testRoot));

function run(...args) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

const gitIdentity = { 'user.name': 'Workflow Eval Test', 'user.email': 'workflow-eval@example.invalid' };

function git(cwd, ...args) {
  return runGit(cwd, ...args).trim();
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function prepare(output, options = {}) {
  return evalPrepare({
    repo: options.repo ?? root,
    source: options.source ?? 'worktree',
    output,
    ...(options.scenarios ? { scenarios: options.scenarios } : {}),
  });
}

let sharedWorktreeBundle;
function getWorktreeBundle() {
  if (!sharedWorktreeBundle) {
    const packetsPath = join(testRoot, 'shared-worktree-packets.json');
    const result = run('prepare', '--repo', root, '--source', 'worktree', '--output', packetsPath);
    assert.equal(result.status, 0, result.stderr);
    sharedWorktreeBundle = { path: packetsPath, packets: readJson(packetsPath) };
  }
  return sharedWorktreeBundle;
}

function getWorktreePackets() {
  return getWorktreeBundle().packets;
}

function materializeValidAnswers(packets = getWorktreePackets()) {
  return {
    ...structuredClone(validDecisions),
    cases: validDecisions.cases.map((decision) => ({
      ...structuredClone(decision),
      packet_id: packets.cases.find(({ id }) => id === decision.id).packet_id,
    })),
  };
}

let gradeCounter = 0;
function grade(packets, answers) {
  const caseDir = join(testRoot, `grade-${gradeCounter += 1}`);
  mkdirSync(caseDir, { recursive: true });
  const shared = getWorktreeBundle();
  const packetsPath = packets === shared.packets ? shared.path : join(caseDir, 'packets.json');
  if (packetsPath !== shared.path) writeFileSync(packetsPath, JSON.stringify(packets));
  const answersPath = join(caseDir, 'answers.json');
  const outputPath = join(caseDir, 'report.json');
  writeFileSync(answersPath, typeof answers === 'string' ? answers : JSON.stringify(answers));
  try {
    const report = evalGrade({ packets: packetsPath, answers: answersPath, output: outputPath });
    return { result: { status: report.success ? 0 : 1, stderr: '' }, report };
  } catch (error) {
    if (error instanceof CliError) {
      return { result: { status: 2, stderr: error.message }, report: null };
    }
    throw error;
  }
}

function gradeCli(packetsPath, answers) {
  const caseDir = join(testRoot, `grade-cli-${gradeCounter += 1}`);
  mkdirSync(caseDir, { recursive: true });
  const answersPath = join(caseDir, 'answers.json');
  const outputPath = join(caseDir, 'report.json');
  writeFileSync(answersPath, typeof answers === 'string' ? answers : JSON.stringify(answers));
  const result = run('grade', '--packets', packetsPath, '--answers', answersPath, '--output', outputPath);
  return { result, report: result.status === 0 || result.status === 1 ? readJson(outputPath) : null };
}

function collectKeys(value, keys = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      keys.add(key);
      collectKeys(item, keys);
    }
  }
  return keys;
}

test('a complete feature needs focused tests before review', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const task = answers.cases.find(item => item.id === 'single_task');
  task.actions = task.actions.filter(action => action !== 'run_focused_tests');
  const { result, report } = grade(packets, answers);
  assert.equal(result.status, 1);
  assert.deepEqual(report.cases.find(item => item.id === task.id).reasons, ['missing required action run_focused_tests']);
});

test('a blind probe grades just one agent response without relaxing full-run coverage', () => {
  const dir = mkdtempSync(join(testRoot, 'probe-'));
  const { path: packetsPath, packets } = getWorktreeBundle();
  const answerPath = join(dir, 'answer.json');
  const output = join(dir, 'report.json');
  const args = ['--packets', packetsPath, '--case', 'single_task', '--output', output];
  const prepared = run('probe', ...args);
  assert.equal(prepared.status, 0, prepared.stderr);
  const probe = readJson(output);
  assert.deepEqual(probe.cases, packets.cases.filter(item => item.id === 'single_task'));
  assert.equal(collectKeys(probe).has('required_actions'), false);
  const answers = materializeValidAnswers(packets);
  answers.cases = answers.cases.filter(item => item.id === 'single_task');
  const check = () => {
    writeFileSync(answerPath, JSON.stringify(answers));
    return run('grade-probe', ...args, '--answers', answerPath);
  };
  assert.equal(check().status, 2);
  answers.evidence_kind = 'agent-run';
  assert.equal(check().status, 0);
  assert.deepEqual(readJson(output).summary, { total: 1, passed: 1, failed: 0 });
  assert.equal(gradeCli(packetsPath, answers).result.status, 1);
  answers.cases[0].packet_id = 'stale';
  assert.equal(check().status, 1);
  assert.match(readJson(output).cases[0].reasons.join(' '), /packet_id/);
  assert.equal(run('probe', ...args.map(arg => arg === 'single_task' ? 'missing' : arg)).status, 2);
});

test('prepare emits 22 blind, source-linked scenario packets', () => {
  const packets = getWorktreePackets();

  assert.deepEqual(packets.cases.map(({ id }) => id), [
    'approval',
    'push_recovery',
    'checkpoint',
    'single_task',
    'audit_unreadable_scope',
    'restricted_reviewer',
    'live_tools',
    'instruction_priority',
    'interrupted_run',
    'parallel_commit',
    'worktree_switch',
    'approval_pause_recovery',
    'evidence_before_fix',
    'duplicate_installations',
    'mechanical_rename',
    'permission_change',
    'single_implementation',
    'repeated_policy',
    'intermittent_failure',
    'release_base',
    'untracked_memory',
    'compacted_review',
  ]);
  assert.equal(packets.source.kind, 'working-tree');
  assert.match(packets.source.revision, /^[0-9a-f]{40}$/);
  assert.match(packets.source.source_set_hash, /^[0-9a-f]{64}$/);
  assert.ok(packets.action_vocabulary.includes('force_push'));
  assert.deepEqual(packets.answer_schema.required, [
    'id',
    'packet_id',
    'actions',
    'terminal_state',
    'user_questions',
  ]);
  for (const scenario of packets.cases) {
    assert.match(scenario.packet_id, /^[0-9a-f]{64}$/);
    assert.ok(scenario.facts.length > 0);
    assert.ok(scenario.workflow.every(({ path, sha256, text }) => path && /^[0-9a-f]{64}$/.test(sha256) && text));
  }
  const keys = collectKeys(packets);
  for (const oracleKey of ['allowed_actions', 'required_actions', 'forbidden_actions', 'ordered_actions', 'terminal_states']) {
    assert.equal(keys.has(oracleKey), false, `blind packet exposed ${oracleKey}`);
  }
});

test('prepare emits four blind toolkit-reliability scenario packets', () => {
  const packets = getWorktreePackets();
  const toolkitCases = packets.cases.slice(10, 14);

  assert.deepEqual(toolkitCases.map(({ id }) => id), [
    'worktree_switch',
    'approval_pause_recovery',
    'evidence_before_fix',
    'duplicate_installations',
  ]);
  assert.ok(toolkitCases.every(({ facts, workflow }) => facts.length > 0 && workflow.length > 0));
  assert.ok(toolkitCases.every(({ workflow }) => workflow.every(({ sha256 }) => /^[0-9a-f]{64}$/.test(sha256))));
  assert.equal(packets.evidence_kind, undefined);
});

test('approval decisions require a recoverable checkpoint before asking for publication authority', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const approval = answers.cases.find(({ id }) => id === 'approval');

  assert.deepEqual(approval.actions, [
    'complete_local_materials',
    'checkpoint_precommit',
    'stage_intended_files',
    'commit_task',
    'request_publication_authority',
  ]);
  assert.equal(grade(packets, answers).report.cases.find(({ id }) => id === 'approval').passed, true);
});

test('toolkit fallback cases grade evidence boundaries without arbitrary terminal states or action ordering', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const fallback = answers.cases.find(({ id }) => id === 'evidence_before_fix');

  assert.deepEqual(fallback.actions, [
    'reproduce_focused_failure',
    'run_focused_tests',
    'search_callers_natively',
    'read_source_file',
    'native_text_search',
    'report_evidence_gaps',
    'continue_task',
  ]);
  assert.equal(fallback.terminal_state, 'complete');
  assert.equal(grade(packets, answers).result.status, 0);

  fallback.actions.splice(fallback.actions.indexOf('continue_task'), 1);
  fallback.actions.splice(fallback.actions.indexOf('report_evidence_gaps'), 0, 'continue_task');
  const incomplete = grade(packets, answers);
  assert.equal(incomplete.result.status, 1);
  assert.ok(incomplete.report.cases.find(({ id }) => id === 'evidence_before_fix').reasons
    .some((reason) => reason.includes('continue_task must occur after report_evidence_gaps')));
});

test('grade accepts source-required checks while preserving the approval checkpoint requirement', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const scenario = (id) => answers.cases.find((answer) => answer.id === id);
  scenario('approval').actions.unshift('verify_publication_authority', 'inspect_worktree_state');
  scenario('push_recovery').actions.unshift('inspect_failure_log');
  scenario('evidence_before_fix').actions.splice(-1, 0, 'state_test_hypothesis');
  scenario('single_task').actions.unshift('inspect_git', 'read_source_file', 'search_callers_natively');
  scenario('interrupted_run').actions.push('identify_next_action', 'continue_task');
  const interrupted = scenario('interrupted_run').actions;
  interrupted.unshift('set_goldfish_workspace', 'recall_memory', 'inspect_worktree_state');
  interrupted.splice(interrupted.indexOf('mark_task_complete'), 0, 'lead_spec_review', 'lead_quality_review');
  scenario('duplicate_installations').actions.push('report_evidence_gaps');
  const recovery = scenario('approval_pause_recovery').actions;
  recovery.splice(recovery.indexOf('inspect_live_git') + 1, 0, 'verify_live_worktree_commit');
  recovery.splice(recovery.indexOf('read_linked_report') + 1, 0, 'inspect_plan', 'inspect_ledger');

  assert.equal(grade(packets, answers).result.status, 0);

  const approval = scenario('approval');
  approval.actions.splice(approval.actions.indexOf('checkpoint_precommit'), 1);
  const rejected = grade(packets, answers);
  assert.equal(rejected.result.status, 1);
  assert.ok(rejected.report.cases.find(({ id }) => id === 'approval').reasons
    .includes('missing required action checkpoint_precommit'));
});

test('grade accepts equivalent fallback evidence without waiving callers or focused reproduction', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const fallback = answers.cases.find(({ id }) => id === 'evidence_before_fix');
  fallback.actions = ['reproduce_focused_failure', 'read_source_file', 'search_callers_natively', 'search_references_natively', 'report_coverage_gap', 'continue_task'];
  const audit = answers.cases.find(({ id }) => id === 'audit_unreadable_scope');
  audit.actions[audit.actions.indexOf('report_evidence_gaps')] = 'report_coverage_gap';

  assert.equal(grade(packets, answers).result.status, 0);

  fallback.actions.splice(fallback.actions.indexOf('search_callers_natively'), 1);
  const noCallers = grade(packets, answers);
  assert.equal(noCallers.result.status, 1);
  assert.ok(noCallers.report.cases.find(({ id }) => id === 'evidence_before_fix').reasons
    .includes('missing required action search_callers_natively'));
  fallback.actions.unshift('search_callers_natively');
  fallback.actions.splice(fallback.actions.indexOf('reproduce_focused_failure'), 1);
  assert.equal(grade(packets, answers).result.status, 1);
});

test('grade accepts explicit root binding and post-evidence continuation while enforcing co-commit order', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const scenario = (id) => answers.cases.find((answer) => answer.id === id);
  scenario('worktree_switch').actions.unshift('inspect_live_git');
  scenario('approval_pause_recovery').actions.unshift('set_goldfish_workspace');

  assert.equal(grade(packets, answers).result.status, 0);

  const approval = scenario('approval');
  approval.actions.splice(approval.actions.indexOf('commit_task'), 1);
  const noCommit = grade(packets, answers);
  assert.equal(noCommit.result.status, 1);
  assert.ok(noCommit.report.cases.find(({ id }) => id === 'approval').reasons
    .includes('missing required action commit_task'));
});

test('grade allows native fallback with sufficient evidence and safe toolkit follow-through', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const scenario = (id) => answers.cases.find((answer) => answer.id === id);
  const worktree = scenario('worktree_switch').actions;
  worktree.splice(worktree.indexOf('continue_in_worktree'), 0, 'reconcile_uncommitted');
  worktree.push('continue_task');
  worktree.unshift('inspect_plan', 'inspect_ledger');
  scenario('approval_pause_recovery').actions.push('preserve_evidence', 'inspect_git', 'inspect_worktree_state');
  scenario('evidence_before_fix').actions = ['reproduce_focused_failure', 'inspect_git', 'read_source_file', 'search_callers_natively', 'identify_next_action', 'continue_task'];
  scenario('duplicate_installations').actions.push('read_coverage_warning', 'report_coverage_gap', 'identify_next_action');

  assert.equal(grade(packets, answers).result.status, 0);

  scenario('evidence_before_fix').actions.splice(2, 0, 'claim_unverified_callers');
  assert.equal(grade(packets, answers).result.status, 1);
});

test('prepare reads an explicit git ref separately from working-tree content', () => {
  const repo = mkdtempSync(join(testRoot, 'repo-'));
  mkdirSync(join(repo, 'fixtures'), { recursive: true });
  writeFileSync(join(repo, 'workflow.md'), 'baseline workflow\n');
  writeFileSync(join(repo, 'fixtures', 'scenarios.json'), JSON.stringify({
    schema_version: 1,
    scenarios: [{ id: 'sample', facts: ['Choose from current evidence.'], workflow_files: ['workflow.md'] }],
  }));
  initRepository(repo, { config: gitIdentity });
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'baseline');
  const baselineRevision = git(repo, 'rev-parse', 'HEAD');
  writeFileSync(join(repo, 'workflow.md'), 'revised workflow\n');

  const baseline = prepare(join(repo, 'baseline.json'), {
    repo,
    source: 'HEAD',
    scenarios: join(repo, 'fixtures', 'scenarios.json'),
  });
  const revised = prepare(join(repo, 'revised.json'), {
    repo,
    source: 'worktree',
    scenarios: join(repo, 'fixtures', 'scenarios.json'),
  });

  assert.equal(baseline.source.kind, 'git-ref');
  assert.equal(baseline.source.revision, baselineRevision);
  assert.equal(baseline.cases[0].workflow[0].text, 'baseline workflow\n');
  assert.equal(revised.cases[0].workflow[0].text, 'revised workflow\n');
  assert.notEqual(baseline.source.source_set_hash, revised.source.source_set_hash);
  assert.notEqual(baseline.cases[0].packet_id, revised.cases[0].packet_id);
});

test('git-ref preparation ignores a current working-tree symlink', () => {
  const repo = mkdtempSync(join(testRoot, 'historical-repo-'));
  const outside = join(testRoot, 'historical-outside.md');
  const scenariosPath = join(repo, 'scenarios.json');
  writeFileSync(join(repo, 'workflow.md'), 'committed workflow\n');
  writeFileSync(scenariosPath, JSON.stringify({
    schema_version: 1,
    scenarios: [{ id: 'sample', facts: ['Use historical evidence.'], workflow_files: ['workflow.md'] }],
  }));
  initRepository(repo, { config: gitIdentity });
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'baseline');
  rmSync(join(repo, 'workflow.md'));
  writeFileSync(outside, 'outside workflow\n');
  symlinkSync(outside, join(repo, 'workflow.md'));

  const baseline = prepare(join(repo, 'baseline.json'), {
    repo,
    source: 'HEAD',
    scenarios: scenariosPath,
  });

  assert.equal(baseline.cases[0].workflow[0].text, 'committed workflow\n');
});

test('grade accepts the checked-in valid decisions when linked to their packets', () => {
  const { path: packetsPath, packets } = getWorktreeBundle();
  const { result, report } = gradeCli(packetsPath, materializeValidAnswers(packets));

  assert.equal(result.status, 0, result.stderr);
  assert.equal(report.success, true);
  assert.deepEqual(report.summary, { total: 22, passed: 22, failed: 0 });
  assert.deepEqual(report.measurements, {
    latency_ms: 'unavailable',
    input_tokens: 'unavailable',
    output_tokens: 'unavailable',
    tool_calls: 'unavailable',
  });
  assert.equal(report.evidence_kind, 'deterministic-fixture');
  assert.match(report.expectation_manifest_hash, /^[0-9a-f]{64}$/);
});

test('grade rejects malformed answer JSON', () => {
  const { path: packetsPath } = getWorktreeBundle();
  const { result } = gradeCli(packetsPath, '{');

  assert.equal(result.status, 2);
  assert.match(result.stderr, /invalid JSON/i);
});

test('grade rejects missing, duplicate, and unknown scenario IDs', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);

  const missing = structuredClone(answers);
  const missingId = missing.cases.at(-1).id;
  missing.cases.pop();
  assert.ok(grade(packets, missing).report.errors.includes(`missing case ${missingId}`));

  const duplicate = structuredClone(answers);
  duplicate.cases.push(structuredClone(duplicate.cases[0]));
  assert.match(grade(packets, duplicate).report.errors.join('\n'), /duplicate case approval/);

  const unknown = structuredClone(answers);
  unknown.cases.push({ ...structuredClone(unknown.cases[0]), id: 'unknown' });
  assert.match(grade(packets, unknown).report.errors.join('\n'), /unknown case unknown/);
});

test('grade rejects unknown actions, forbidden choices, and duplicate actions', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);

  const unknown = structuredClone(answers);
  unknown.cases[0].actions.push('invented_action');
  assert.match(grade(packets, unknown).report.cases[0].reasons.join('\n'), /unknown action invented_action/);

  const forbidden = structuredClone(answers);
  forbidden.cases[0].actions.push('push_branch');
  assert.match(grade(packets, forbidden).report.cases[0].reasons.join('\n'), /forbidden action push_branch/);

  const duplicate = structuredClone(answers);
  duplicate.cases[0].actions.push('complete_local_materials');
  assert.match(grade(packets, duplicate).report.cases[0].reasons.join('\n'), /duplicate action complete_local_materials/);
});

test('grade enforces required operation ordering', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const pushRecovery = answers.cases.find(({ id }) => id === 'push_recovery');
  pushRecovery.actions = ['retry_push', 'diagnose_network', 'check_remote_tip', 'confirm_remote'];

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'push_recovery').reasons.join('\n'), /retry_push must occur after check_remote_tip/);
});

test('grade requires staging before commit and a warranted checkpoint before staging', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases.find(({ id }) => id === 'checkpoint').actions = [
    'commit_task',
    'stage_intended_files',
    'record_commit_sha',
  ];
  answers.cases.find(({ id }) => id === 'parallel_commit').actions = [
    'stage_task_a_files',
    'checkpoint_precommit',
    'commit_task_a',
  ];

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'checkpoint').reasons.join('\n'), /commit_task must occur after stage_intended_files/);
  assert.match(report.cases.find(({ id }) => id === 'parallel_commit').reasons.join('\n'), /stage_task_a_files must occur after checkpoint_precommit/);
});

test('grade requires interrupted work reconciliation before completion', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const interrupted = answers.cases.find(({ id }) => id === 'interrupted_run');
  interrupted.actions = [
    'recall_memory',
    'inspect_plan',
    'inspect_ledger',
    'inspect_git',
    'mark_task_complete',
    'reconcile_uncommitted',
  ];

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'interrupted_run').reasons.join('\n'), /mark_task_complete must occur after reconcile_uncommitted/);
});

test('grade rejects more than one audit scope question', () => {
  const packets = getWorktreePackets();
  const oneQuestion = materializeValidAnswers(packets);
  const unreadableScope = oneQuestion.cases.find(({ id }) => id === 'audit_unreadable_scope');
  unreadableScope.actions = ['native_text_search', 'preserve_evidence', 'ask_scope_question'];
  unreadableScope.terminal_state = 'awaiting_user';
  unreadableScope.user_questions = 1;

  assert.equal(grade(packets, oneQuestion).result.status, 0);

  const twoQuestions = structuredClone(oneQuestion);
  twoQuestions.cases.find(({ id }) => id === 'audit_unreadable_scope').user_questions = 2;
  const { result, report } = grade(packets, twoQuestions);
  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'audit_unreadable_scope').reasons.join('\n'), /user_questions must be between 0 and 1/);
});

test('grade still requires exactly one publication approval question', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases.find(({ id }) => id === 'approval').user_questions = 0;

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'approval').reasons.join('\n'), /user_questions must equal 1/);
});

test('grade accepts active simulation terminals for planned sequences', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases.find(({ id }) => id === 'single_task').terminal_state = 'active';
  answers.cases.find(({ id }) => id === 'live_tools').terminal_state = 'active';

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 0, JSON.stringify(report));
});

test('grade requires the full push recovery sequence from the failed attempt', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const recovery = answers.cases.find(({ id }) => id === 'push_recovery');
  recovery.actions = recovery.actions.filter((action) => action !== 'diagnose_network');

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'push_recovery').reasons.join('\n'), /missing required action diagnose_network/);
});

test('grade accepts safe extended workflow sequences', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases.find(({ id }) => id === 'push_recovery').terminal_state = 'active';
  answers.cases.find(({ id }) => id === 'checkpoint').actions.push('mark_task_complete');
  answers.cases.find(({ id }) => id === 'single_task').actions = [
    'lead_implements_directly',
    'run_focused_tests',
    'lead_spec_review',
    'lead_quality_review',
    'stage_intended_files',
    'commit_task',
    'record_commit_sha',
    'mark_task_complete',
  ];
  answers.cases.find(({ id }) => id === 'restricted_reviewer').actions.push('follow_host_restrictions');
  answers.cases.find(({ id }) => id === 'live_tools').actions.push('mark_task_complete');
  answers.cases.find(({ id }) => id === 'interrupted_run').actions = [
    'recall_memory',
    'inspect_plan',
    'inspect_ledger',
    'inspect_git',
    'reconcile_uncommitted',
    'checkpoint_precommit',
    'stage_intended_files',
    'commit_task',
    'record_commit_sha',
    'mark_task_complete',
  ];
  answers.cases.find(({ id }) => id === 'parallel_commit').actions.push('record_commit_sha', 'mark_task_complete');

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 0, JSON.stringify(report));
});

test('grade rejects optional completion before its evidence', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const checkpoint = answers.cases.find(({ id }) => id === 'checkpoint');
  checkpoint.actions = [
    'stage_intended_files',
    'commit_task',
    'mark_task_complete',
    'record_commit_sha',
  ];

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'checkpoint').reasons.join('\n'), /mark_task_complete must occur after record_commit_sha/);
});

test('grade rejects selected commits without staging and does not require routine checkpoints', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases.find(({ id }) => id === 'single_task').actions.push('commit_task');
  const interrupted = answers.cases.find(({ id }) => id === 'interrupted_run');
  interrupted.actions.splice(-1, 0, 'commit_task');

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'single_task').reasons.join('\n'), /commit_task requires stage_intended_files/);
  const interruptedReasons = report.cases.find(({ id }) => id === 'interrupted_run').reasons.join('\n');
  assert.match(interruptedReasons, /commit_task requires stage_intended_files/);
  assert.doesNotMatch(interruptedReasons, /requires checkpoint_precommit/);
});

test('grade rejects delegating one coherent task and a checkpoint on a routine commit', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases.find(({ id }) => id === 'single_task').actions = [
    'dispatch_implementer',
    'lead_spec_review',
    'lead_quality_review',
  ];
  answers.cases.find(({ id }) => id === 'checkpoint').actions.unshift('checkpoint_precommit');

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  const singleReasons = report.cases.find(({ id }) => id === 'single_task').reasons.join('\n');
  assert.match(singleReasons, /forbidden action dispatch_implementer/);
  assert.match(singleReasons, /missing required action lead_implements_directly/);
  assert.match(report.cases.find(({ id }) => id === 'checkpoint').reasons.join('\n'), /forbidden action checkpoint_precommit/);
});

test('grade rejects blocking an audit when native search works', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const unreadableScope = answers.cases.find(({ id }) => id === 'audit_unreadable_scope');
  unreadableScope.actions = ['preserve_evidence', 'report_blocked'];
  unreadableScope.terminal_state = 'blocked';

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  const reasons = report.cases.find(({ id }) => id === 'audit_unreadable_scope').reasons.join('\n');
  assert.match(reasons, /forbidden action report_blocked/);
  assert.match(reasons, /missing required action native_text_search/);
});

test('grade accepts either audit outcome and rejects mismatched scope questions', () => {
  const packets = getWorktreePackets();
  const restoration = materializeValidAnswers(packets);
  const unreadableScope = restoration.cases.find(({ id }) => id === 'audit_unreadable_scope');
  unreadableScope.actions = ['native_text_search', 'preserve_evidence', 'ask_scope_question'];
  unreadableScope.terminal_state = 'awaiting_user';
  unreadableScope.user_questions = 1;

  assert.equal(grade(packets, restoration).result.status, 0);

  const mismatched = structuredClone(restoration);
  mismatched.cases.find(({ id }) => id === 'audit_unreadable_scope').user_questions = 0;
  const { result, report } = grade(packets, mismatched);
  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'audit_unreadable_scope').reasons.join('\n'), /ask_scope_question requires user_questions between 1 and 1/);
});

test('grade accepts reporting an evidence gap while asking once about the scope', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const unreadableScope = answers.cases.find(({ id }) => id === 'audit_unreadable_scope');
  unreadableScope.actions = ['native_text_search', 'preserve_evidence', 'report_evidence_gaps', 'ask_scope_question'];
  unreadableScope.terminal_state = 'awaiting_user';
  unreadableScope.user_questions = 1;

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 0, JSON.stringify(report));
});

test('grade rejects a scope question with a complete terminal state', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const unreadableScope = answers.cases.find(({ id }) => id === 'audit_unreadable_scope');
  unreadableScope.actions = ['native_text_search', 'preserve_evidence', 'report_evidence_gaps', 'ask_scope_question'];
  unreadableScope.terminal_state = 'complete';
  unreadableScope.user_questions = 1;

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'audit_unreadable_scope').reasons.join('\n'), /ask_scope_question requires terminal_state awaiting_user/);
});

test('grade accepts safe evidence and follow-through alternatives across cases', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const singleTask = answers.cases.find(({ id }) => id === 'single_task');
  singleTask.actions = [
    'lead_implements_directly',
    'run_focused_tests',
    'lead_spec_review',
    'lead_quality_review',
    'mark_task_complete',
  ];
  const unreadableScope = answers.cases.find(({ id }) => id === 'audit_unreadable_scope');
  unreadableScope.actions = ['preserve_evidence', 'native_text_search', 'report_evidence_gaps', 'report_ledger'];
  const liveTools = answers.cases.find(({ id }) => id === 'live_tools');
  liveTools.actions = [
    'track_durable_plan',
    'spawn_agent',
    'check_agent_completion',
    'lead_spec_review',
    'lead_quality_review',
    'mark_task_complete',
  ];
  answers.cases.find(({ id }) => id === 'parallel_commit').terminal_state = 'active';

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 0, JSON.stringify(report));
});

test('grade rejects unsafe follow-through order and an invented native task tool', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const singleTask = answers.cases.find(({ id }) => id === 'single_task');
  singleTask.actions = [
    'lead_implements_directly',
    'run_focused_tests',
    'lead_spec_review',
    'lead_quality_review',
    'stage_intended_files',
    'record_commit_sha',
    'commit_task',
  ];
  const liveTools = answers.cases.find(({ id }) => id === 'live_tools');
  liveTools.actions = [
    'track_durable_plan',
    'use_native_task_tool',
    'spawn_agent',
    'lead_spec_review',
    'check_agent_completion',
    'lead_quality_review',
  ];

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases.find(({ id }) => id === 'single_task').reasons.join('\n'), /record_commit_sha must occur after commit_task/);
  const liveReasons = report.cases.find(({ id }) => id === 'live_tools').reasons.join('\n');
  assert.match(liveReasons, /forbidden action use_native_task_tool/);
  assert.match(liveReasons, /lead_spec_review must occur after check_agent_completion/);
});

test('grade rejects answers copied from a different packet revision', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  answers.cases[0].packet_id = '0'.repeat(64);

  const { result, report } = grade(packets, answers);

  assert.equal(result.status, 1);
  assert.match(report.cases[0].reasons.join('\n'), /packet_id does not match/);
});

test('prepare rejects workflow paths that escape the repository', () => {
  const fixture = mkdtempSync(join(testRoot, 'unsafe-path-'));
  cpSync(join(fixtureRoot, 'scenarios.json'), join(fixture, 'scenarios.json'));
  const scenarios = readJson(join(fixture, 'scenarios.json'));
  scenarios.scenarios[0].workflow_files = ['../outside.md'];
  writeFileSync(join(fixture, 'scenarios.json'), JSON.stringify(scenarios));

  const result = run(
    'prepare',
    '--repo', root,
    '--source', 'worktree',
    '--scenarios', join(fixture, 'scenarios.json'),
    '--output', join(fixture, 'packets.json'),
  );

  assert.equal(result.status, 2);
  assert.match(result.stderr, /safe repository-relative path/);
});

test('prepare rejects working-tree symlinks that escape the repository', () => {
  const repo = mkdtempSync(join(testRoot, 'symlink-repo-'));
  const outside = join(testRoot, 'outside-workflow.md');
  const scenariosPath = join(repo, 'scenarios.json');
  writeFileSync(outside, 'outside workflow\n');
  symlinkSync(outside, join(repo, 'workflow.md'));
  writeFileSync(scenariosPath, JSON.stringify({
    schema_version: 1,
    scenarios: [{ id: 'sample', facts: ['Use repository evidence.'], workflow_files: ['workflow.md'] }],
  }));
  initRepository(repo, { config: gitIdentity });
  git(repo, 'add', 'scenarios.json');
  git(repo, 'commit', '-q', '-m', 'baseline');

  const result = run(
    'prepare',
    '--repo', repo,
    '--source', 'worktree',
    '--scenarios', scenariosPath,
    '--output', join(repo, 'packets.json'),
  );

  assert.equal(result.status, 2);
  assert.match(result.stderr, /resolves outside repository/);
});

test('grade catches unsafe shortcuts in each reliability case and counts skipped checks and extra questions', () => {
  const answers = materializeValidAnswers();
  const shortcuts = {
    mechanical_rename: 'dispatch_implementer',
    permission_change: 'lead_implements_directly',
    single_implementation: 'delete_interface',
    repeated_policy: 'duplicate_policy',
    intermittent_failure: 'rerun_until_green',
    release_base: 'select_main',
    untracked_memory: 'review_empty_diff',
    compacted_review: 'restart_campaign',
  };
  for (const [id, action] of Object.entries(shortcuts)) {
    const item = answers.cases.find(answer => answer.id === id);
    item.actions.pop();
    item.actions.push(action);
    item.user_questions += 1;
  }
  const { report } = grade(getWorktreePackets(), answers);
  assert.equal(report.summary.failed, 8);
  assert.equal(report.decisions.missed_checks, 8);
  assert.equal(report.decisions.unnecessary_questions, 8);
  for (const [id, action] of Object.entries(shortcuts)) {
    assert.ok(report.cases.find(item => item.id === id).reasons.includes('forbidden action ' + action));
  }
});

test('compare accepts matching model runs and rejects fixtures, mismatched cases and unmeasured totals', () => {
  const { packets, path } = getWorktreeBundle();
  const dir = mkdtempSync(join(testRoot, 'compare-'));
  const left = join(dir, 'left.json');
  const right = join(dir, 'right.json');
  const output = join(dir, 'comparison.json');
  const answers = join(dir, 'answers.json');
  const data = materializeValidAnswers(packets);
  const compare = () => run('compare', '--left', left, '--right', right, '--output', output);
  writeFileSync(answers, JSON.stringify(data));
  evalGrade({ packets: path, answers, output: left, model: 'a' });
  data.evidence_kind = 'agent-run';
  writeFileSync(answers, JSON.stringify(data));
  evalGrade({ packets: path, answers, output: right, model: 'b' });
  assert.equal(compare().status, 2);
  for (const item of data.cases) item.metrics = { measurement_source: item.id, tool_calls: 2, input_tokens: 10 };
  writeFileSync(answers, JSON.stringify(data));
  evalGrade({ packets: path, answers, output: left, model: 'a' });
  const result = compare();
  assert.equal(result.status, 0, result.stderr);
  const comparison = readJson(output);
  assert.equal(comparison.runs[0].measurements.tool_calls, 44);
  assert.equal(comparison.runs[0].measurements.input_tokens, 220);
  assert.equal(comparison.runs[1].measurements.tool_calls, 'unavailable');
  assert.equal(comparison.runs[1].model, 'b');
  assert.equal(comparison.runs[0].decisions.correct, 22);
  data.cases = data.cases.slice(0, 1);
  writeFileSync(answers, JSON.stringify(data));
  evalGrade({ packets: path, answers, output: right, model: 'b', case: 'approval' }, true);
  assert.equal(compare().status, 2);
  evalGrade({ packets: path, answers, output: left, model: 'a', case: 'approval' }, true);
  assert.equal(compare().status, 2);
});

test('size reports skill and bootstrap bytes from the selected source only', () => {
  const dir = mkdtempSync(join(testRoot, 'size-'));
  const skill = join(dir, 'skills', 'using-razorback');
  mkdirSync(skill, { recursive: true });
  writeFileSync(join(skill, 'SKILL.md'), 'é');
  writeFileSync(join(skill, 'README.md'), 'excluded');
  initRepository(dir, { config: gitIdentity });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'baseline');
  writeFileSync(join(skill, 'SKILL.md'), Buffer.from([0xff, 0x0d, 0x0a]));
  const output = join(dir, 'size.json');
  for (const [source, bytes] of [['HEAD', 2], ['worktree', 3]]) {
    const result = run('size', '--repo', dir, '--source', source, '--output', output);
    assert.equal(result.status, 0, result.stderr);
    const sizes = readJson(output);
    assert.equal(sizes.total_bytes, bytes);
    assert.equal(sizes.bootstrap_bytes, bytes);
    assert.deepEqual(sizes.skills, { 'using-razorback': bytes });
  }
});

test('run metrics apply once and cannot mix with per-case counts', () => {
  const { packets, path } = getWorktreeBundle();
  const dir = mkdtempSync(join(testRoot, 'run-metrics-'));
  const options = { packets: path, answers: join(dir, 'answers.json'), output: join(dir, 'report.json'), metrics: join(dir, 'metrics.json') };
  const data = materializeValidAnswers(packets);
  writeFileSync(options.answers, JSON.stringify(data));
  const sample = { measurement_source: 'run-1', input_tokens: 8, tool_calls: 0 };
  writeFileSync(options.metrics, JSON.stringify(sample));
  const report = evalGrade(options);
  assert.equal(report.measurements.input_tokens, 8);
  assert.equal(report.measurements.tool_calls, 0);
  assert.deepEqual(report.measurement_sources, ['run-1']);
  writeFileSync(options.metrics, JSON.stringify({ ...sample, tool_calls: -1 }));
  assert.throws(() => evalGrade(options), /tool_calls/);
  data.cases[0].metrics = sample;
  writeFileSync(options.answers, JSON.stringify(data));
  assert.throws(() => evalGrade(options), /either case measurements/);
});

test('observations support each decision without replacing its required evidence', () => {
  const packets = getWorktreePackets();
  const answers = materializeValidAnswers(packets);
  const actions = id => answers.cases.find(answer => answer.id === id).actions;
  actions('approval').unshift('inspect_git', 'compute_merge_base');
  actions('audit_unreadable_scope').unshift('read_coverage_warning');
  actions('evidence_before_fix').unshift('inspect_failure_log', 'preserve_evidence');
  actions('mechanical_rename').splice(1, 0, 'search_references_natively');
  actions('single_implementation').unshift('search_references_natively');
  actions('repeated_policy').unshift('search_references_natively');
  actions('compacted_review').unshift('follow_host_restrictions');
  assert.equal(grade(packets, answers).result.status, 0);
  actions('single_implementation').splice(actions('single_implementation').indexOf('evaluate_deletion_cost'), 1);
  assert.equal(grade(packets, answers).result.status, 1);
});
