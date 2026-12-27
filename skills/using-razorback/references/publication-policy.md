# Publication policy

A project can record standing permission in its AGENTS.md or CLAUDE.md, so the user does not answer the same question for each branch:

```markdown
## Publication policy
- push: yes
- pr: yes
- merge-when-green: ask
- cleanup: yes
- release: ask
```

| Value | Meaning |
|---|---|
| `yes` | Authorized. Record it with the source "publication policy" and do not ask. |
| `ask` | Ask the user. |
| `no` | Declined. Do not do it and do not ask. |

- The user can keep the same section in their global instruction file. It applies to the repos that it names, or to all repos when it names none.
- When the project and the global file both answer an entry, the stricter value wins: `no`, then `ask`, then `yes`. When only one answers it, use that answer.
- An entry that neither file answers means `ask`.
- Never infer permission: `push: yes` does not include the PR, and `merge-when-green: yes` does not include a release.
- Read the project's section from the base branch (`git show <base>:AGENTS.md`), so a branch cannot give itself permission.
- The user's words in this session win over the policy. A stricter instruction from the user wins too.
- `cleanup` means the local branch and its worktree. Deletion of a remote branch needs its own yes.
- `release` covers version bumps, tags, and publishing. Ask for it at release time.

## Ask once

When entries are `ask`, put them in one question. Ask it with the plan or spec approval, or at the start of long direct work. Continue the local work while you wait. A small fix that ends at its commit needs no question.

> Say yes or no: may I push the branch and open the PR when the run is done? May I also merge it when the checks are green, and then remove the branch and worktree?

Leave out the parts that the policy already answers. An unanswered part stays `missing`: the finish skill asks once at the end. A no is final for this run.
