import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as app from './app.mjs';

const rows = JSON.parse(readFileSync(new URL('cases.json', import.meta.url)));
assert.ok(rows.length && rows.length <= 24);
for (const { name, rule, input, want } of rows) {
  test(name, () => assert.deepEqual(app[rule](input), want));
}
