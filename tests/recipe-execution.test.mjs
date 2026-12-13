import test from 'node:test';
import assert from 'node:assert/strict';
import { section } from './helpers/markdown.mjs';
import { read } from './helpers/repo.mjs';

const SHARED_CLI_REVIEW = 'skills/codex-cli/references/shared-cli-review.md';

const DELEGATION_SKILLS = [
  'skills/claude-cli/SKILL.md',
  'skills/codex-cli/SKILL.md',
  'skills/grok-cli/SKILL.md',
  'skills/cursor-agent/SKILL.md',
  'skills/agy-cli/SKILL.md',
];

const HEADING = '## Running These Recipes';

const preamble = (source) => section(source, HEADING, { includeHeading: true, skipFences: true }).trimEnd();

test('shared-cli-review.md owns the canonical Running These Recipes contract', () => {
  const body = preamble(read(SHARED_CLI_REVIEW));

  assert.match(body, /ONE shell invocation/);
  assert.match(body, /do not\s+survive between harness tool calls/);
  assert.match(body, /^SKILL_DIR=/m);
  assert.match(body, /^set -u$/m);
});

for (const rel of DELEGATION_SKILLS) {
  test(`${rel} defines SKILL_DIR before the first recipe uses it`, () => {
    const source = read(rel);
    const heading = source.indexOf(HEADING);
    assert.ok(heading >= 0, `${rel} is missing the "${HEADING}" section`);

    const firstUse = source.indexOf('$SKILL_DIR');
    assert.ok(firstUse >= 0, `${rel} never uses $SKILL_DIR`);
    assert.ok(
      heading < firstUse,
      `${rel} uses $SKILL_DIR at offset ${firstUse} before defining it at ${heading}`,
    );
  });

  test(`${rel} keeps the single-invocation SKILL_DIR + set -u reminder pointing to shared-cli-review.md`, () => {
    const body = preamble(read(rel));
    assert.match(body, /ONE shell invocation/);
    assert.match(body, /SKILL_DIR=/);
    assert.match(body, /`set -u`/);
    assert.match(body, /do not\s+survive between harness tool calls/);
    assert.match(body, /shared-cli-review\.md/);
  });
}

test('cursor-agent does not reference review-only variables in Running These Recipes', () => {
  const body = preamble(read('skills/cursor-agent/SKILL.md'));
  assert.doesNotMatch(body, /\$REVIEW_ROOT|\$DIFF|\$TARGET/);
});
