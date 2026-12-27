# After the merge

Use this when the user says "merge it" or "I merged it", when a T3 or PR notice says that the PR merged, or after Step 6a merged it.

## 1. Merge, if the user said "merge it"

These words authorize the merge of the named PR and the cleanup after it. They do not authorize a release.

```bash
gh pr view <branch> --json number,state,isDraft,headRefOid,baseRefName
gh pr checks <branch>
gh pr merge <number> --match-head-commit <headRefOid> --squash   # or --merge / --rebase, as the project does
```

- Do not merge a draft, a PR with a failed or pending required check, or a head that you did not verify. Say what is missing. For pending checks, wait and then merge.
- Do not pass `--delete-branch`: it skips the checks of the script below.

## 2. Clean up

Go to the main worktree first, because the script keeps a linked worktree that it runs in. Set `SKILL_DIR` to the directory of the finish skill.

```bash
cd <main worktree> && node "$SKILL_DIR/scripts/after-merge.mjs"           # dry run
cd <main worktree> && node "$SKILL_DIR/scripts/after-merge.mjs" --apply   # do it
```

| Who said that it merged | Action |
|---|---|
| The user ("merge it", "I merged it"), or `cleanup` is authorized | Dry run, read it, then `--apply` |
| Only a notice, and `cleanup` is `ask` or missing | Dry run, show it, and ask once. A notice alone is not permission. |
| `cleanup` is declined | Report the leftovers. Change nothing. |

- `--base <branch>` sets the base when it is not the default branch.
- `--delete-remote` also deletes the remote branch. Use it only when the user asked for that.

When the main worktree is clean and on a merged branch, the script switches it to the local base, then deletes the branch. The dry run shows the switch.

The script proves each merge: the branch tip is in the fetched base, or a merged PR has the same head commit. It handles every linked worktree the same way, including those under `~/.t3/worktrees`. It never uses `--force` on a worktree. It keeps, and names:

- unmerged branches, and new branches with no commits of their own
- the current linked worktree, locked worktrees, and worktrees whose folder is missing
- the main worktree and its branch, when it has changes or when the base is checked out in another worktree
- worktrees with uncommitted, untracked, or valuable ignored files, or with files marked skip-worktree or assume-unchanged

If this session runs in the merged worktree, do this step last: the directory goes away.

## 3. Report

Copy the proof lines. For each kept item that belongs to this work, say what the user can do. Do not delete the listed files yourself: ask first.
