import assert from 'node:assert/strict';
import test from 'node:test';
import { read } from './helpers/repo.mjs';

test('cross-model convergence declares one immutable three-round campaign', async () => {
  const skill = await read('skills/cross-model-convergence/SKILL.md');

  assert.match(skill, /razorback:managing-review-campaigns/);
  assert.match(skill, /workflow: convergence/);
  assert.match(skill, /evidence_target: cross-model-reviewed/);
  assert.match(skill, /participants: lead, <selected different-model reviewers>/);
  assert.match(skill, /external_invocation_budget: <selected external reviewers \+ 1>/);
  assert.match(skill, /max_rounds: 3/);
  assert.match(skill, /round: 0\/3/);
  assert.match(skill, /one selected external reviewer yields budget 2; two selected external reviewers yield budget 3/i);
  assert.match(skill, /Select the different-model reviewers explicitly requested or deliberately chosen for this campaign/i);
  assert.match(skill, /Dispatch each selected reviewer exactly once/i);
  assert.match(skill, /different model from the lead/);
  assert.match(skill, /campaign_closed: yes/);
  assert.doesNotMatch(skill, /The lead and one external reviewer/);
  assert.doesNotMatch(skill, /Select all available/i);
  assert.doesNotMatch(skill, /default 4 \(initial audit \+ 3 fix rounds\)/);
});

test('cross-model unavailability closes an auditable zero-call campaign', async () => {
  const skill = await read('skills/cross-model-convergence/SKILL.md');

  assert.match(skill, /When no different-model reviewer is available before setup/i);
  assert.match(skill, /participants: lead[\s\S]*external_invocation_budget: 0[\s\S]*external_invocations: 0\/0/);
  assert.match(skill, /evidence: lead-only[\s\S]*campaign_closed: yes/);
  assert.match(skill, /new campaign requires a new explicit user request/i);
  assert.match(skill, /evidence: <strongest label actually earned>/);
});

test('completed required discovery is not invalidated by optional confirmer loss', async () => {
  const skill = await read('skills/cross-model-convergence/SKILL.md');

  assert.match(skill, /required discovery obligation is satisfied once that reviewer supplies usable evidence/i);
  assert.match(skill, /later optional confirmation failure does not retroactively block/i);
  assert.match(skill, /lead completes confirmation/i);
});

test('pre-merge review accounts for two external passes, one retry, and local confirmation', async () => {
  const skill = await read('skills/pre-merge-review/SKILL.md');

  assert.match(skill, /razorback:managing-review-campaigns/);
  assert.match(skill, /workflow: pre-merge/);
  assert.match(skill, /evidence_target: external-reviewed/);
  assert.match(skill, /external_invocation_budget: 3` \(two passes and one retry\)/);
  assert.match(skill, /max_rounds: 2/);
  assert.match(skill, /external_invocations: 0\/3/);
  assert.match(skill, /general pass[\s\S]*external_invocations: 1\/3/);
  assert.match(skill, /security pass[\s\S]*external_invocations: 2\/3/);
  assert.match(skill, /local confirmation/i);
  assert.match(skill, /without a post-fix external re-review/i);
});

test('pre-merge review and reviewer prompts count failed output and allow one retry per campaign', async () => {
  const skill = await read('skills/pre-merge-review/SKILL.md');
  assert.match(skill, /Malformed, incomplete, or schema-invalid output consumes this pass's invocation/);
  assert.match(skill, /\*\*One retry per campaign\.\*\*/);
  assert.match(skill, /Do not retry when the wait is longer than 60 minutes, when login fails, or when the pass already gave valid output/);
  assert.match(await read('skills/managing-review-campaigns/SKILL.md'), /the pre-merge profile predeclares one retry of a failed call/);

  for (const reviewer of ['codex', 'claude']) {
    const prompt = await read(`skills/pre-merge-review/reviewer-prompts/${reviewer}.md`);

    assert.match(prompt, /one retry per campaign with `RETRY=--retry`/);
    assert.match(prompt, /"\$REVIEW_REF" \$\{RETRY:-\} \|\| exit 1/);
    assert.doesNotMatch(prompt, /schema-valid partial output exists[\s\S]*use it/i);
    assert.doesNotMatch(prompt, /retry \*\*once\*\*/i);
    assert.doesNotMatch(prompt, /single-retry rule/i);
    assert.doesNotMatch(prompt, /persists after one retry/i);
    assert.doesNotMatch(prompt, /truncated review is usually re-run in full/i);
  }
});

test('routine scoped SDD fix review stays outside campaign management', async () => {
  const skill = await read('skills/subagent-driven-development/references/fix-loop.md');

  assert.match(skill, /routine scoped fix review[\s\S]*does not start a review campaign/i);
  assert.match(skill, /broad discovery or dispatches an external reviewer[\s\S]*razorback:managing-review-campaigns/i);
  assert.match(skill, /4th attempt/);
});

test('delegated execution checkpoints and recovery preserve campaign terminal state', async () => {
  const skill = (await read('skills/subagent-driven-development/SKILL.md')) + (await read('skills/using-razorback/references/run-recovery.md'));

  assert.match(skill, /immutable REVIEW CAMPAIGN setup and current counters/i);
  assert.match(skill, /REVIEW CAMPAIGN STATUS/);
});

test('single-agent execution checkpoints and recovery preserve campaign terminal state', async () => {
  const skill = (await read('skills/executing-plans/SKILL.md')) + (await read('skills/using-razorback/references/run-recovery.md'));

  assert.match(skill, /immutable REVIEW CAMPAIGN setup and current counters/i);
  assert.match(skill, /REVIEW CAMPAIGN STATUS/);
});

test('morning report renders bounded campaign evidence', async () => {
  const template = await read('skills/finishing-a-development-branch/morning-report-template.md');

  assert.match(template, /Review campaign/);
  assert.match(template, /\{\{review_campaign_state\}\}/);
  assert.match(template, /\{\{review_campaign_evidence\}\}/);
  assert.match(template, /\{\{review_campaign_round\}\}/);
  assert.match(template, /\{\{review_campaign_external_invocations\}\}/);
  assert.match(template, /\{\{review_campaign_open_critical_high\}\}/);
  assert.match(template, /\{\{review_campaign_open_medium_low\}\}/);
  assert.match(template, /\{\{review_campaign_open_above_floor\}\}/);
});
