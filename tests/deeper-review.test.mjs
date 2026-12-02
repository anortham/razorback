import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { read, root } from './helpers/repo.mjs';
import { section } from './helpers/markdown.mjs';

const council = () => read('skills/running-review-councils/SKILL.md');
const seats = () => read('skills/running-review-councils/seats.md');
const bootstrap = () => read('skills/using-razorback/SKILL.md');

const seatNames = () =>
  [...section(council(), '## Seats').matchAll(/^\| ([a-z-]+) \|/gm)].map((match) => match[1]);

test('every council seat in the table has a section in seats.md', () => {
  const names = seatNames();

  assert.deepEqual(names, ['security', 'audit-and-logging', 'hostile-user', 'performance', 'test-quality', 'maintainability']);
  for (const name of names) assert.match(seats(), new RegExp(`^## ${name}$`, 'm'));
});

test('a council finds and records, and never fixes or gates', () => {
  const body = council();

  assert.match(body, /A council runs on request, never as a gate on ordinary work/);
  assert.match(body, /No fixes, no commits of code, no second round/);
  assert.match(body, /Check every finding before you record it/);
  assert.match(body, /docs\/reviews\/YYYY-MM-DD-<scope>\.md/);
});

test('a council sends the scope to an outside model only when the user names it', () => {
  const outside = section(council(), '## Outside Models');

  assert.match(outside, /only when the user names it/);
  assert.match(outside, /razorback:security-review/);
  assert.match(outside, /razorback:managing-review-campaigns/);
});

test('the findings template gives each finding a check and a status', () => {
  const template = read('skills/running-review-councils/findings-template.md');

  for (const field of ['Severity', 'Where', 'Evidence', 'Check', 'Status']) {
    assert.match(template, new RegExp(`\\*\\*${field}:\\*\\*`));
  }
  assert.match(template, /^## Decisions needed$/m);
  assert.match(template, /^## Unverified$/m);
});

test('the performance seat covers test suite time and repeated runs', () => {
  const performance = section(seats(), '## performance');

  assert.match(performance, /Run the suite once with per-test times/);
  assert.match(performance, /Fixed sleeps/);
  assert.match(performance, /run the same scope twice on an unchanged tree/);
  assert.match(performance, /razorback:refactoring-test-suites/);
});

test('the maintainability seat reviews for a person with no agent', () => {
  const maintainability = section(seats(), '## maintainability');

  assert.match(maintainability, /with no agent to help/);
  assert.ok(existsSync(join(root, 'skills/architecture-quality/design-principles.md')));
  for (const name of ['KISS', 'YAGNI', 'DRY', 'Single responsibility', 'Dependency inversion']) {
    assert.match(read('skills/architecture-quality/design-principles.md'), new RegExp(name));
  }
});

test('a suggestion is one report line that never stops the work', () => {
  const suggestions = section(bootstrap(), '## Suggestions');

  assert.match(suggestions, /It never stops, delays, or gates the work/);
  assert.match(suggestions, /A row matches only when this task's own change did what the row says/);
  assert.match(suggestions, /No row matches: no suggestion/);
});

test('every skill a suggestion names exists', () => {
  const named = [...section(bootstrap(), '## Suggestions').matchAll(/`razorback:([a-z-]+)`/g)].map((match) => match[1]);

  assert.ok(named.length >= 4);
  for (const name of named) assert.ok(existsSync(join(root, 'skills', name, 'SKILL.md')), name);
});

test('the audit skill keeps the audit trail apart from the logs and the record', () => {
  const body = read('skills/logging-and-auditing/SKILL.md');

  assert.match(body, /Not the console, not the operational log, not a field on the record it describes/);
  assert.match(body, /Every denied or rejected attempt/);
  assert.match(body, /no audit record, no change/);
  assert.match(body, /do not stop the work for one/);
});

test('the hostile user skill runs the app, keeps each break as a test, and does not fix', () => {
  const body = read('skills/hostile-user-testing/SKILL.md');

  assert.match(body, /\*\*Run the real app\*\*/);
  assert.match(body, /\*\*Keep each break as a test\*\*/);
  assert.match(body, /\*\*Do not fix\.\*\*/);
  assert.match(body, /Not tried/);
});
