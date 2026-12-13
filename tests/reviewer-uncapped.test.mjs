import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers/repo.mjs';
import { PRE_MERGE_REVIEWER_PROMPTS, REVIEWER_CLI_SKILLS, REVIEWER_DOCUMENTS as REVIEWER_DOCS } from './helpers/reviewer-documents.mjs';

const SHARED_CLI_REVIEW = 'skills/codex-cli/references/shared-cli-review.md';
const ALL_REVIEWER_DOCS = [...REVIEWER_DOCS, SHARED_CLI_REVIEW];

function normalized(text) {
  return text.replace(/\s+/g, ' ');
}

function capOccurrences(text, flag) {
  return text
    .split('\n')
    .map((line, index) => ({ line: index + 1, text: line }))
    .filter(({ text: line }) => new RegExp(`${flag}[= ]+[\\d.]`).test(line));
}

test('no reviewer recipe passes a turn cap', () => {
  for (const rel of ALL_REVIEWER_DOCS) {
    assert.deepEqual(
      capOccurrences(read(rel), '--max-turns'),
      [],
      `${rel} passes --max-turns a value — reviewer recipes are uncapped, scope comes from the prompt`,
    );
  }
});

test('no reviewer recipe passes a spend cap', () => {
  for (const rel of ALL_REVIEWER_DOCS) {
    assert.deepEqual(
      capOccurrences(read(rel), '--max-budget-usd'),
      [],
      `${rel} passes --max-budget-usd a value — reviewer recipes set no dollar ceiling`,
    );
  }
});

test('the cap scanner distinguishes a passed value from prose naming the flag', () => {
  assert.deepEqual(capOccurrences('  --max-turns 15 \\', '--max-turns'), [{ line: 1, text: '  --max-turns 15 \\' }]);
  assert.deepEqual(capOccurrences('do NOT add `--max-turns` back', '--max-turns'), []);
  assert.deepEqual(capOccurrences('  --max-budget-usd 5.00 \\', '--max-budget-usd'), [
    { line: 1, text: '  --max-budget-usd 5.00 \\' },
  ]);
});

test('shared-cli-review.md owns the canonical uncapped, campaign-budget, and failsafe timeout contract', () => {
  const shared = normalized(read(SHARED_CLI_REVIEW));

  assert.match(shared, /No per-invocation turn\/spend caps/);
  assert.match(
    shared,
    /Every CLI call counts once against the caller's campaign `external_invocation_budget`/,
  );
  assert.match(
    shared,
    /one internally uncapped invocation does not waive the campaign budget/i,
  );
  assert.match(
    shared,
    /Before a second review call or any multi-reviewer dispatch[^.]*`razorback:managing-review-campaigns`/,
  );
  assert.match(shared, /Timeout is a failsafe, not a budget/i);
  assert.match(shared, /1800000/);
});

test('every reviewer CLI skill references shared-cli-review.md and prepare-review-bundle', () => {
  for (const rel of REVIEWER_CLI_SKILLS) {
    const doc = read(rel);
    assert.match(
      doc,
      /shared-cli-review\.md/,
      `${rel} must reference shared-cli-review.md for uncapped and failsafe rules`,
    );
    assert.match(
      doc,
      /prepare-review-bundle/,
      `${rel} must invoke prepare-review-bundle for payload transport`,
    );
    assert.match(
      doc,
      /failsafe/i,
      `${rel} must point to the failsafe timeout contract`,
    );
    assert.doesNotMatch(
      doc,
      /\b(600000|1200000)\b/,
      `${rel} still documents a sub-30-minute review timeout — the failsafe is a single flat value`,
    );
  }
});

test('pre-merge-review and its reviewer prompts pin the 30-minute failsafe without sub-30-minute timeouts', () => {
  const preMerge = read('skills/pre-merge-review/SKILL.md');
  assert.match(preMerge, /failsafe/i);
  assert.match(preMerge, /1800000/);
  assert.doesNotMatch(preMerge, /\b(600000|1200000)\b/);

  for (const rel of PRE_MERGE_REVIEWER_PROMPTS) {
    const doc = read(rel);
    assert.match(doc, /shared-cli-review\.md/, `${rel} must reference shared-cli-review.md`);
    assert.match(doc, /failsafe/i, `${rel} must reference the failsafe timeout contract`);
    assert.doesNotMatch(doc, /\b(600000|1200000)\b/, `${rel} must not document a sub-30-minute timeout`);
  }
});

const RERUN_ESCALATIONS = [
  /rais(e|ing) [^.]*timeout[^.]*re-run/i,
  /split(ting)? the (review|diff)[^.]*(smaller|chunks)/i,
];

function rerunEscalations(text) {
  return text
    .split('\n')
    .map((line, index) => ({ line: index + 1, text: line }))
    .filter(({ text: line }) => !/\bdo not\b|\bdon't\b|\bnever\b/i.test(line))
    .filter(({ text: line }) => RERUN_ESCALATIONS.some((pattern) => pattern.test(line)));
}

test('no reviewer doc tells the lead to re-run a burned attempt', () => {
  for (const rel of ALL_REVIEWER_DOCS) {
    assert.deepEqual(
      rerunEscalations(read(rel)),
      [],
      `${rel} tells the lead to retry a dead run — a second full attempt is the runaway, not a long review`,
    );
  }
});

test('the re-run scanner catches the escalation wording it replaced', () => {
  const raiseAndRetry = "- **Timeout** — first raise the Bash tool's timeout parameter and re-run.";
  assert.equal(rerunEscalations(raiseAndRetry).length, 1);

  const splitAndRetry = 'If it still times out, split the review into smaller chunks rather than retrying.';
  assert.equal(rerunEscalations(splitAndRetry).length, 1);

  const prohibition = 'Do NOT raise the timeout and re-run, and do NOT split the diff into smaller chunks.';
  assert.deepEqual(rerunEscalations(prohibition), []);
});
