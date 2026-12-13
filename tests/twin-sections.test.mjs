import test from 'node:test';
import assert from 'node:assert/strict';
import { section } from './helpers/markdown.mjs';
import { read } from './helpers/repo.mjs';

const SDD = 'skills/subagent-driven-development/SKILL.md';
const PLANS = 'skills/executing-plans/SKILL.md';

// subagent-driven-development and executing-plans are alternative-load skills: a run
// loads one or the other, never both. That makes their shared sections invisible to
// each other, and they have drifted apart before. These three sections are deliberate
// near-twins, so every line that differs must be a listed, named divergence.
const TWINS = [
  {
    heading: '## Blockers',
    divergences: [
      {
        name: 'executing-plans spells out the reason-your-way-forward bias rule; SDD leaves it to the taxonomy',
        plans: /^- A blocker is real only when you cannot reason your way to a plan-consistent path forward\.$/,
      },
      {
        name: 'closing line: executing-plans adds "If a reasonable path exists, take it."',
        sdd: /^Anything else: pick the plan-consistent option, note the choice in your report, continue\. Full definitions in the taxonomy\.$/,
        plans: /^Anything else: pick the plan-consistent option, note the choice in your report, continue\. If a reasonable path exists, take it\. Full definitions in the taxonomy\.$/,
      },
    ],
    invariants: [
      { name: 'points at the authoritative taxonomy', match: /blocker-taxonomy\.md/ },
      { name: 'press-on-and-flag bias rule', match: /When in doubt, press on and flag/ },
      { name: 'no silently swallowed judgment calls', match: /Never silently swallow a judgment call/ },
      { name: 'blocker #1 credentials', match: /Credentials \/ auth \/ env broken/ },
      { name: 'blocker #2 destructive action', match: /Destructive action not authorized by the plan/ },
      { name: 'blocker #3 plan-contradicting data', match: /Plan-contradicting data/ },
      { name: 'blocker #4 safety-critical ambiguity', match: /Safety-critical ambiguity/ },
      { name: 'blocker #5 unresolvable test failures', match: /Unresolvable test failures/ },
      { name: 'everything else is decide-and-note', match: /Anything else: pick the plan-consistent option/ },
    ],
  },
];

function extractSection(text, heading) {
  return section(text, heading)
    .split('\n')
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter((line) => line !== '');
}

// Returns everything a reviewer needs to judge the pair: divergent lines nobody claimed
// (new drift) and allowlist entries that no longer match (a rotting allowlist).
function compareTwin(sddLines, plansLines, divergences) {
  const inPlans = new Set(plansLines);
  const inSdd = new Set(sddLines);
  const onlyInSdd = sddLines.filter((line) => !inPlans.has(line));
  const onlyInPlans = plansLines.filter((line) => !inSdd.has(line));

  const claims = (line, side) => divergences.some((d) => d[side]?.test(line));

  return {
    unclaimedInSdd: onlyInSdd.filter((line) => !claims(line, 'sdd')),
    unclaimedInPlans: onlyInPlans.filter((line) => !claims(line, 'plans')),
    stale: divergences
      .filter(
        (d) =>
          (d.sdd && !onlyInSdd.some((line) => d.sdd.test(line))) ||
          (d.plans && !onlyInPlans.some((line) => d.plans.test(line)))
      )
      .map((d) => d.name),
  };
}

const RECOVERY = 'skills/using-razorback/references/run-recovery.md';
const CHECKPOINTS = 'skills/using-razorback/references/checkpoint-policy.md';

const sddText = read(SDD);
const plansText = read(PLANS);

for (const twin of TWINS) {
  test(`${twin.heading} stays a twin across both execution skills`, () => {
    const result = compareTwin(
      extractSection(sddText, twin.heading),
      extractSection(plansText, twin.heading),
      twin.divergences
    );

    assert.deepEqual(
      result.unclaimedInSdd,
      [],
      `${SDD} ${twin.heading} drifted. Mirror the change in ${PLANS}, or add a named divergence to TWINS.`
    );
    assert.deepEqual(
      result.unclaimedInPlans,
      [],
      `${PLANS} ${twin.heading} drifted. Mirror the change in ${SDD}, or add a named divergence to TWINS.`
    );
    assert.deepEqual(
      result.stale,
      [],
      `Allowlisted divergences for ${twin.heading} no longer match anything — the sections converged, so delete these entries.`
    );
  });

  // The line compare only proves the text matches. These assert the rules themselves are
  // present on both sides, which is the whole guard for a pair that shares no verbatim lines.
  test(`${twin.heading} keeps its shared rules in both execution skills`, () => {
    const sections = { [SDD]: extractSection(sddText, twin.heading).join('\n'), [PLANS]: extractSection(plansText, twin.heading).join('\n') };

    for (const [file, section] of Object.entries(sections)) {
      for (const invariant of twin.invariants) {
        assert.match(section, invariant.match, `${file} ${twin.heading} lost rule invariant: ${invariant.name}`);
      }
    }
  });
}

test('## Checkpoints lives once in checkpoint-policy.md and both execution skills point at it', () => {
  const policy = read(CHECKPOINTS);
  for (const file of [SDD, PLANS]) {
    const body = extractSection(read(file), '## Checkpoints').join('\n');
    assert.match(body, /references\/checkpoint-policy\.md/, `${file} ## Checkpoints must point at ${CHECKPOINTS}`);
    assert.doesNotMatch(body, /goldfish:checkpoint/, `${file} ## Checkpoints restates the policy instead of pointing at ${CHECKPOINTS}`);
  }
  const sddCheckpoints = extractSection(read(SDD), '## Checkpoints').join('\n');
  assert.match(sddCheckpoints, /In `parallel-lead-commit`,? workers neither checkpoint nor commit; the lead owns both\./);

  const invariants = [
    ['uses goldfish:checkpoint', /`goldfish:checkpoint`/],
    ['checkpoints are selective', /only when it carries information a later session needs: a consequential decision \(with the rejected alternative\), a surprising failure with evidence, or unfinished work that needs a handoff/],
    ['a warranted checkpoint travels with its commit', /When a checkpoint is warranted for a commit, write it before that commit and explicitly stage the checkpoint artifact/],
    ['routine commits need no checkpoint', /Routine commits and phase boundaries need no checkpoint\./],
    ['Goldfish is optional', /If Goldfish is unavailable, record the same facts in the plan, the ledger, or the run report\./],
    ['save again only when durable task state changes', /Save another checkpoint only when durable task state changes; an unchanged resume does not create a duplicate checkpoint\./],
    ['a checkpoint is a fast, non-blocking memory write', /A checkpoint is a fast, non-blocking memory write/],
    ['never a stop, a gate, or a reason to ask the user', /a stop, a review gate, or a reason to ask the user anything/],
    ['a phase boundary is not a stop', /A phase boundary is not a stop: finishing a phase never means pausing for confirmation\./],
    ['write it and continue immediately', /immediately continue/],
    ['checkpoint-only follow-up commits do not recurse', /checkpoint-only follow-up commit/i],
    ['handoff: likely context loss', /\*\*Likely context loss\*\*/],
    ['handoff: pre-review campaign setup', /\*\*Pre-review\*\*[\s\S]*immutable REVIEW CAMPAIGN setup and current counters/],
    ['handoff: post-review campaign status', /\*\*Post-review\*\*[\s\S]*REVIEW CAMPAIGN STATUS/],
    ['delegated parallel-lead-commit ownership', /In `parallel-lead-commit`,? workers neither checkpoint nor commit; the lead owns both\./],
  ];
  for (const [name, pattern] of invariants) {
    assert.match(policy, pattern, `${CHECKPOINTS} lost rule invariant: ${name}`);
  }
});

test('## Recovery lives once in run-recovery.md and both execution skills point at it', () => {
  const recovery = read(RECOVERY);
  for (const file of [SDD, PLANS]) {
    const section = extractSection(read(file), '## Recovery').join('\n');
    assert.match(section, /references\/run-recovery\.md/, `${file} ## Recovery must point at ${RECOVERY}`);
    assert.doesNotMatch(section, /goldfish:recall/, `${file} ## Recovery restates the sequence instead of pointing at ${RECOVERY}`);
  }
  assert.match(recovery, /only on a resumed run/i);
  assert.match(recovery, /If Goldfish is available, call `goldfish:recall` with `workspace` set to the absolute current project\/worktree root/);
  assert.match(recovery, /Read the report linked by the checkpoint before choosing the next task\./);
  assert.match(recovery, /A checkpoint records prior user-granted authority; it does not grant publication authority\./);
  assert.match(recovery, /Without Goldfish, recover from the report and git state\./);
  assert.match(recovery, /campaign_closed: yes[\s\S]*terminal/i);
  assert.match(recovery, /do not dispatch another reviewer/i);
  assert.match(recovery, /noting which acceptance-criteria checkboxes are already `\[x\]`/);
  assert.match(recovery, /`git log --oneline <base>\.\.HEAD`/);
  assert.match(recovery, /Identify the next incomplete task and resume execution\./);
  assert.match(recovery, /Name the next action explicitly, even if it is to keep waiting for publication authority/);
  assert.match(recovery, /## Delegated runs \(subagent-driven-development only\)/);
  assert.match(recovery, /Do not trust a completion record that has no verifiable commit\./);
  assert.match(recovery, /Subagent IDs from the prior session cannot be resumed post-compaction/);
});

test('a divergence nobody allowlisted is reported against the side that drifted', () => {
  const result = compareTwin(
    ['shared rule', 'known SDD extra', 'sneaky new SDD line'],
    ['shared rule', 'sneaky new plans line'],
    [{ name: 'known SDD extra', sdd: /^known SDD extra$/ }]
  );

  assert.deepEqual(result.unclaimedInSdd, ['sneaky new SDD line']);
  assert.deepEqual(result.unclaimedInPlans, ['sneaky new plans line']);
  assert.deepEqual(result.stale, []);
});

test('an allowlist entry that matches nothing is reported as stale', () => {
  const result = compareTwin(
    ['shared rule'],
    ['shared rule'],
    [{ name: 'divergence that was since reconciled', sdd: /^gone$/ }]
  );

  assert.deepEqual(result.stale, ['divergence that was since reconciled']);
});

test('twin sections are compared with whitespace normalized, not byte-for-byte', () => {
  const section = extractSection('## H\n\n-   a   rule\n    wrapped   oddly\n\n## Next\n', '## H');

  assert.deepEqual(section, ['- a rule', 'wrapped oddly']);
});
