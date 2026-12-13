import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { read, root } from './helpers/repo.mjs';

const GENERAL_PROMPT = 'skills/codex-cli/adversarial-prompt.txt';
const SECURITY_PROMPT = 'skills/security-review/security-adversarial-prompt.txt';

const SHARED_SECTIONS = ['OPERATING STANCE', 'FINDING BAR', 'CALIBRATION', 'GROUNDING', 'INPUT TRUST'];

const REMOVED_DUPLICATES = [
  'skills/claude-cli/adversarial-prompt.txt',
  'skills/grok-cli/adversarial-prompt.txt',
  'skills/agy-cli/adversarial-prompt.txt',
];

const SHARED_PROMPT_CONSUMERS = [
  'skills/claude-cli/SKILL.md',
  'skills/grok-cli/SKILL.md',
  'skills/agy-cli/SKILL.md',
  'skills/pre-merge-review/reviewer-prompts/claude.md',
];

function section(promptText, label, name) {
  const paragraph = promptText.split(/\n\n+/).find((p) => p.startsWith(name));
  assert.ok(paragraph, `${label} is missing the "${name}" section`);
  return paragraph;
}

test('duplicate per-CLI adversarial prompt copies are removed and callers share the canonical template', () => {
  for (const rel of REMOVED_DUPLICATES) {
    assert.equal(
      existsSync(join(root, rel)),
      false,
      `${rel} was consolidated into ${GENERAL_PROMPT} — do not reintroduce duplicate copies`,
    );
  }
  for (const rel of SHARED_PROMPT_CONSUMERS) {
    assert.match(
      read(rel),
      /\.\.\/codex-cli\/adversarial-prompt\.txt/,
      `${rel} must reference the shared template at ../codex-cli/adversarial-prompt.txt`,
    );
  }
});

test('general and security adversarial prompts keep shared sections byte-identical', () => {
  const generalText = read(GENERAL_PROMPT);
  const securityText = read(SECURITY_PROMPT);

  for (const name of SHARED_SECTIONS) {
    assert.equal(
      section(securityText, SECURITY_PROMPT, name),
      section(generalText, GENERAL_PROMPT, name),
      `${SECURITY_PROMPT} "${name}" drifted from ${GENERAL_PROMPT} — keep shared sections byte-identical across both templates`,
    );
  }
  assert.ok(section(generalText, GENERAL_PROMPT, 'ATTACK SURFACE'));
  assert.ok(section(securityText, SECURITY_PROMPT, 'ATTACK SURFACE'));
});

test('both canonical adversarial prompts open with their pinned model-neutral sentences', () => {
  assert.equal(
    read(GENERAL_PROMPT).split('\n')[0],
    'You are performing an adversarial software review.',
    `${GENERAL_PROMPT} line 1 changed — keep the model-neutral opening so every reviewer CLI shares it`,
  );
  assert.equal(
    read(SECURITY_PROMPT).split('\n')[0],
    'You are performing an adversarial security review.',
    `${SECURITY_PROMPT} line 1 changed — restore the pinned model-neutral opening so any reviewer CLI can carry the security pass`,
  );
});

test('both canonical adversarial prompts declare placeholders in the canonical order', () => {
  for (const label of [GENERAL_PROMPT, SECURITY_PROMPT]) {
    const order = [...read(label).matchAll(/\{\{[A-Z_]+\}\}/g)].map((match) => match[0]);
    assert.deepEqual(
      order,
      ['{{TARGET_LABEL}}', '{{USER_FOCUS}}', '{{REVIEW_INPUT}}'],
      `${label} placeholder order`,
    );
  }
});

test('shared adversarial prompt stays tool-neutral and never instructs Bash', () => {
  const prompt = read(GENERAL_PROMPT);
  const flattened = prompt.replace(/\s+/g, ' ');

  assert.doesNotMatch(
    prompt,
    /\bBash\b/,
    `${GENERAL_PROMPT} names Bash, but allowlisted reviewers block Bash — keep the shared prompt tool-neutral`,
  );
  assert.ok(
    flattened.includes('Investigate read-only; do not modify files.'),
    `${GENERAL_PROMPT} must carry the canonical read-only investigation sentence`,
  );
});

test('the section extractor flags a one-character mutation in a shared section', () => {
  const sample = [
    'You are performing an adversarial security review.',
    '',
    'CALIBRATION:',
    'Prefer one strong finding over several weak ones.',
    '',
    'GROUNDING:',
    'Every finding must be defensible from the provided context.',
  ].join('\n');
  const mutated = sample.replace('strong', 'str0ng');
  assert.notEqual(section(mutated, 'sample', 'CALIBRATION'), section(sample, 'sample', 'CALIBRATION'));
  assert.equal(section(mutated, 'sample', 'GROUNDING'), section(sample, 'sample', 'GROUNDING'));
});
