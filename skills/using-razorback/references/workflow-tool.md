# Workflow tool and Ultracode (Claude Code)

Ultracode sets how the work is done. Razorback sets what is done.

| Ultracode decides | Razorback still decides |
|---|---|
| How many agents run, and in how many phases | The scope: what the user asked for |
| How deep each check goes | The finish line, and when to stop |
| When a workflow runs instead of one agent | The one full gate, the evidence, and the review-round cap |

- "Exhaustive" means deeper checks of the asked work. It does not mean more cases, more features, or a second discovery round.
- Before the first workflow, write the finish line in one sentence: "Done = the 381 local files parse." When it is met and checked, stop. List other findings in the report.
- Ultracode does not grant push, PR, merge, or release authority.
- With Ultracode on, "the current agent does it directly" means: the lead owns the task, and a workflow does the substantive parts. A trivial edit or a chat answer needs no workflow.
- With Ultracode off, use the normal rules. The user must ask for a workflow.

## Map the skills to scripts

Load the skill for its rules. Use the script for the dispatch.

| Skill | In a Workflow script |
|---|---|
| `razorback:subagent-driven-development` | One `agent()` per independent task. Its prompt is the filled implementer prompt with the brief path. The lead reviews and integrates after the workflow returns. |
| `razorback:requesting-code-review` | Read-only reviewers with `agentType: 'razorback:code-reviewer'` and a findings `schema`, one topic each. They may replace the lead's first read, never the lead's decision. |
| `razorback:running-review-councils` | One `agent()` per seat in `parallel()`. The lead merges duplicates and writes the findings file. No fix stage. |
| `razorback:managing-review-campaigns` | One discovery phase, then one confirmation of the fix diff. No loop that runs until no findings remain. The round cap counts workflows too. |
| `razorback:dispatching-parallel-agents` | One `agent()` per problem in `parallel()`, each with its own scope and tests. |

## Rules for the script

- **Separate test author** (only when `razorback:test-driven-development` calls for one): run the author in a first workflow. The lead checks the cases and saves the files outside the tree. An `isolation: 'worktree'` checkout holds only committed files, so give the implementer the saved path and have it copy the files in before coding. The lead compares them afterwards and commits the verified pair. Never commit a red handoff.
- **Edits in parallel:** give each implementer `isolation: 'worktree'` and its own files. For split acceptance the lead commits the pair in that worktree. Otherwise the implementer commits on its branch. Return the path, branch, and commit. One implementer at a time needs no worktree.
- **Integration:** the lead merges each branch, reads the diff, and removes the worktree when its commits are on the main branch of the run.
- **Reviewers are read-only.** They change no file and run no full suite.
- **Tests:** each agent runs only the tests of its own scope. The lead runs the full gate once, after the last workflow. Never put the full gate in a script stage.
- **Long commands:** an agent keeps each wait under 4 minutes.
- **No nested agents.** An agent in a script starts no agents of its own.
- **Failed agents:** `agent()` can return `null`. Report the gap. Do not count it as "no findings".

## The verify stage

In measured reviews, verifier agents rejected 3.6% of the findings and used a third of the tokens. They rejected almost no finding that had a reproduction. They rejected 20 to 29% of judgement findings.

1. Ask each finder for a `reproduction` field: a command and its output, or a failing test. Tell it to report only defects that this change caused.
2. Use one batch verifier only for findings without a reproduction. Do not start one agent per finding.
3. The lead checks the other findings while it fixes them: the reproduction must fail first.

```js
export const meta = {
  name: 'review-branch',
  description: 'Review the branch diff by topic, then verify judgement findings once',
  phases: [{ title: 'Find' }, { title: 'Verify' }],
}
const { diffRange, topics, findingsSchema, verdictsSchema } = args
const reviews = await parallel(topics.map(topic => () =>
  agent(`Review ${diffRange} for ${topic}. Read-only. Report only defects that this change caused. Give a reproduction when you can.`,
    { label: topic, phase: 'Find', agentType: 'razorback:code-reviewer', schema: findingsSchema })))
const failedTopics = topics.filter((_, i) => !reviews[i])
const findings = reviews.filter(Boolean).flatMap(review => review.findings)
const judgement = findings.filter(finding => !finding.reproduction)
const verdicts = judgement.length
  ? await agent(`Try to refute each finding. Give one verdict for each: ${JSON.stringify(judgement)}`, { phase: 'Verify', schema: verdictsSchema })
  : null
return { findings, verdicts, failedTopics }
```
