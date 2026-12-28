#!/usr/bin/env node
// Keeps the instruction-tier ruleset in sync across its host copies.
//
// Layer 1: every host copy, once its host-specific frontmatter is stripped, must
// byte-equal the canonical body.
// Layer 2: SKILL.md is the runtime source of truth, subagent-rules.md is the
// dispatched-subagent restatement, and session-start.md is the short text that Claude
// Code gets at session start. They carry the evidence rules but legitimately differ in
// framing and length, so none can be byte-compared. Instead, assert the load-bearing
// rules survive verbatim in ALL FOUR files. Rewording a rule in any one of them trips
// this, which is the reminder to propagate it to the others.
//
// Usage: node scripts/check-rule-copies.mjs [root]   (root defaults to the repo root)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const stripFrontmatter = (text) => text.replace(/^---\n[\s\S]*?\n---\n*/, '').trim();
const trim = (text) => text.trim();

const CANONICAL_PATH = 'skills/using-razorback/references/instruction-tier.md';
const SKILL_PATH = 'skills/using-razorback/SKILL.md';
const SUBAGENT_PATH = 'skills/using-razorback/references/subagent-rules.md';
const SESSION_PATH = 'skills/using-razorback/references/session-start.md';

// Compact copies: same body as the canonical, host-specific frontmatter stripped.
const COPIES = [
  ['.cursor/rules/razorback.mdc', stripFrontmatter],
  ['.windsurf/rules/razorback.md', trim],
  ['.clinerules/razorback.md', trim],
  ['.kiro/steering/razorback.md', stripFrontmatter],
  ['.github/copilot-instructions.md', trim],
];

// Load-bearing rules that must appear verbatim in EVERY invariant source below.
export const INVARIANTS = [
  'Read the code a change touches before you edit it',
  "Find a symbol's callers before changing it",
  'A search that finds no caller is not proof that none exists',
  'Do not infer or invent API shapes',
  'choose the safest plan-consistent path', // evidence-gap rule
  'On an unchanged tree, rerun only after naming the changed condition or hypothesis. Limit the run to what tests it. Keep both results.', // test-scope rule
  "capture a wide run's output to a file", // read captured output, never rerun to re-read
  'rerun only the failing test ids', // after-failure loop
  'A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is a branch-gate scope: it runs once against the whole batch of tasks, never after each task', // slow-tier rule
  'No stubs, placeholders, fake data, or hard-coded happy paths standing in for real behavior', // real-behavior rule
  'Do not weaken tests or docs to make incomplete work look complete', // honest-check rule
  'Keep accepted tests read-only during implementation',
];

// The four files that restate the evidence rules. Not byte-comparable to each other:
// the canonical is the compact instruction-tier ruleset, SKILL.md is the full runtime skill,
// subagent-rules.md is the dispatched-subagent restatement, and session-start.md is the
// short Claude Code session text.
const INVARIANT_SOURCES = [CANONICAL_PATH, SKILL_PATH, SUBAGENT_PATH, SESSION_PATH];

export function checkRuleCopies(root = path.join(import.meta.dirname, '..')) {
  const read = (relPath) =>
    fs.readFileSync(path.join(root, relPath), 'utf8').replace(/\r\n/g, '\n').trim();

  const canonical = read(CANONICAL_PATH);

  let failed = false;

  for (const [relPath, normalize] of COPIES) {
    if (normalize(read(relPath)) !== canonical) {
      console.error(`${relPath} drifted from ${CANONICAL_PATH}`);
      failed = true;
    }
  }

  for (const label of INVARIANT_SOURCES) {
    const text = label === CANONICAL_PATH ? canonical : read(label);
    for (const phrase of INVARIANTS) {
      if (!text.includes(phrase)) {
        console.error(`${label} is missing rule invariant: "${phrase}"`);
        failed = true;
      }
    }
  }

  if (failed) {
    console.error(
      `Update the copied rule text, or propagate the rule wording across: ${INVARIANT_SOURCES.join(', ')}.`
    );
    return false;
  }

  console.log(
    `${COPIES.length} rule copies match ${CANONICAL_PATH}; ` +
      `${INVARIANTS.length} rule invariants present in all ${INVARIANT_SOURCES.length} sources ` +
      `(${INVARIANT_SOURCES.join(', ')}).`
  );
  return true;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const target = fileURLToPath(import.meta.url);
  const entry = path.resolve(process.argv[1]);
  if (entry === target) return true;
  try {
    return fs.realpathSync(entry) === fs.realpathSync(target);
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const root = process.argv[2] ? path.resolve(process.argv[2]) : path.join(import.meta.dirname, '..');
  if (!checkRuleCopies(root)) process.exit(1);
}
