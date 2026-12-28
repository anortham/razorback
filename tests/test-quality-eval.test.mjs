import test from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../scripts/test-quality-eval.mjs';
import { readJson } from './helpers/repo.mjs';

test('the controls distinguish every seeded fault from correct behavior', () => {
  const controls = readJson('tests/fixtures/test-quality/controls.json');
  const result = score(controls);
  assert.deepEqual(result.falseAlarms, []);
  assert.deepEqual(result.missed, []);
  assert.equal(new Set(result.caught).size, 31);
});

test('only a correct expectation can catch a fault, and repeated detections count once', () => {
  const input = { jobs: [{ id: 9, due: 4, priority: 1, lease: 4 }], now: 4, limit: 1 };
  const row = { rule: 'claim', name: 'eligible at both boundaries', input, want: [9] };
  const result = score([row, { ...row, name: 'same case' }, { ...row, name: 'wrong', want: [] }]);
  assert.deepEqual(result.falseAlarms, ['wrong']);
  assert.deepEqual(result.caught, ['due-exclusive', 'lease-exclusive']);
  assert.deepEqual(result.hits['same case'], result.caught);
  assert.equal(result.soleDetectors, 0);
  assert.equal(score([row]).soleDetectors, 1);
});

test('malformed or over-budget trials fail grading', () => {
  const row = { rule: 'claim', name: 'empty', input: { jobs: [], now: 1, limit: 1 }, want: [] };
  for (const rows of [
    [], [row, row], [{ ...row, rule: 'unknown' }],
    [{ ...row, input: { jobs: [], now: 1, limit: -1 } }],
    [{ ...row, rule: 'invoice', input: { lines: [], credit: -1, member: false } }],
    [{ ...row, rule: 'exportReport', input: { actor: null, pending: [], report: {} } }],
    Array.from({ length: 25 }, (_, i) => ({ ...row, name: String(i) })),
  ]) {
    assert.throws(() => score(rows));
  }
});
