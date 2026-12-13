import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { root } from './helpers/repo.mjs';

const pluginPath = path.join(root, '.opencode', 'plugins', 'razorback.js');
const mod = await import(pathToFileURL(pluginPath).href);

const MARKER = '<EXTREMELY_IMPORTANT>\nYou have razorback.';

async function makeTransform() {
  const hooks = await mod.RazorbackPlugin({ client: {}, directory: root });
  return hooks['experimental.chat.messages.transform'];
}

function makeOutput(text) {
  return {
    messages: [{
      info: { role: 'user' },
      parts: [{ type: 'text', text }],
    }],
  };
}

function bootstrapParts(output) {
  return output.messages[0].parts.filter(
    (part) => part.type === 'text' && part.text.startsWith(MARKER),
  );
}

test('exports BOOTSTRAP_MARKER equal to the bootstrap opening', () => {
  assert.equal(mod.BOOTSTRAP_MARKER, MARKER);
});

test('injects a bootstrap that starts with the marker', async () => {
  const transform = await makeTransform();
  const output = makeOutput('Plan the feature');
  await transform({}, output);
  assert.equal(output.messages[0].parts.length, 2);
  assert.equal(bootstrapParts(output).length, 1);
  assert.equal(output.messages[0].parts[1].text, 'Plan the feature');
});

test('injects when the first user message merely mentions EXTREMELY_IMPORTANT', async () => {
  const transform = await makeTransform();
  const output = makeOutput("Is there an 'EXTREMELY_IMPORTANT' block in your context?");
  await transform({}, output);
  assert.equal(bootstrapParts(output).length, 1);
  await transform({}, output);
  assert.equal(bootstrapParts(output).length, 1);
});

test('leaves a first user message that already starts with the marker alone', async () => {
  const transform = await makeTransform();
  const output = makeOutput(`${MARKER}\n\nalready injected`);
  const before = structuredClone(output);
  await transform({}, output);
  assert.deepEqual(output, before);
});

test('tool mapping tells the model to drop the razorback: prefix for skill ids', async () => {
  const transform = await makeTransform();
  const output = makeOutput('Load a skill');
  await transform({}, output);
  const [bootstrap] = bootstrapParts(output);
  assert.match(bootstrap.text, /razorback:[a-z0-9-]+/);
  assert.ok(bootstrap.text.includes('drop the `razorback:` prefix'));
  assert.ok(bootstrap.text.includes('`razorback:brainstorming` → `skill` with `name: "brainstorming"`'));
});

test('keeps only opencode harness blocks and drops other harnesses, markers, and frontmatter', async () => {
  const transform = await makeTransform();
  const output = makeOutput('Start session');
  await transform({}, output);
  const [bootstrap] = bootstrapParts(output);

  assert.match(bootstrap.text, /\*\*In OpenCode:\*\*/);
  assert.match(bootstrap.text, /- \*\*OpenCode:\*\*/);
  assert.doesNotMatch(bootstrap.text, /\*\*In Claude Code:\*\*/);
  assert.doesNotMatch(bootstrap.text, /\*\*In Cursor:\*\*/);
  assert.doesNotMatch(bootstrap.text, /\*\*In Codex \(CLI or desktop app\):\*\*/);
  assert.doesNotMatch(bootstrap.text, /- \*\*Codex:\*\*/);
  assert.doesNotMatch(bootstrap.text, /<!-- \/?harness/);
  assert.doesNotMatch(bootstrap.text, /^name: using-razorback$/m);
});

test('loads bootstrap lazily after fast-path guards and memoizes it per plugin instance', async (t) => {
  const readSpy = t.mock.method(fs, 'readFileSync');
  const transform = await makeTransform();

  // Skipped calls must not touch disk
  await transform({}, { messages: [] });
  await transform({}, { messages: [{ info: { role: 'assistant' }, parts: [{ type: 'text', text: 'hi' }] }] });
  await transform({}, { messages: [{ info: { role: 'user' }, parts: [] }] });
  await transform({}, makeOutput(`${MARKER}\n\nalready injected`));
  assert.equal(readSpy.mock.callCount(), 0);

  // First injection reads SKILL.md once; subsequent injections reuse the memoized string
  const first = makeOutput('First session');
  const second = makeOutput('Second session');
  await transform({}, first);
  await transform({}, second);
  assert.equal(readSpy.mock.callCount(), 1);
  assert.equal(bootstrapParts(first)[0].text, bootstrapParts(second)[0].text);
});

test('strips CRLF frontmatter, filters CRLF harness blocks, and fails open on empty filter result', async (t) => {
  const crlfSkill = [
    '---',
    'name: using-razorback',
    'description: test',
    '---',
    '',
    '<!-- harness:claude-code -->',
    'CLAUDE ONLY',
    '<!-- /harness -->',
    '<!-- harness:opencode -->',
    'OPENCODE ONLY',
    '<!-- /harness -->',
    '<!-- harness:Not Valid -->',
    'SHARED BODY',
    '',
  ].join('\r\n');

  t.mock.method(fs, 'readFileSync', () => crlfSkill);
  const transform = await makeTransform();
  const output = makeOutput('Check CRLF');
  await transform({}, output);
  const [bootstrap] = bootstrapParts(output);

  assert.doesNotMatch(bootstrap.text, /\r/);
  assert.doesNotMatch(bootstrap.text, /name: using-razorback/);
  assert.doesNotMatch(bootstrap.text, /CLAUDE ONLY/);
  assert.match(bootstrap.text, /OPENCODE ONLY/);
  assert.match(bootstrap.text, /<!-- harness:Not Valid -->\nSHARED BODY/);

  // Fail-open when every line belongs to another harness
  t.mock.method(fs, 'readFileSync', () => '<!-- harness:codex -->\r\nCODEX ONLY\r\n<!-- /harness -->\r\n');
  const failOpenTransform = await makeTransform();
  const failOpenOutput = makeOutput('Check fail-open');
  await failOpenTransform({}, failOpenOutput);
  assert.match(bootstrapParts(failOpenOutput)[0].text, /CODEX ONLY/);
});
