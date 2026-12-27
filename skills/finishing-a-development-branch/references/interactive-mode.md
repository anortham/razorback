# Interactive Mode

## Contents

- Step 1: Verify branch gate
- Step 2: Determine base branch
- Step 3: Present options
- Step 4: Execute choice
- Step 5: Cleanup worktree (Options 1 and 4)
- Step 6: Reconcile remaining source-control state
- Quick reference
- Common mistakes

Used when the user invokes the skill directly ("finish this branch").

## Step 1: Verify branch gate

Run Check B (Step 6) first, so uncommitted work is landed or named before the gate and before anything is published.

Run the plan's `branch-gate` scope, or cite a passing ledger entry for current HEAD. Running the branch gate includes running the plan's declared Security scope commands (`security-secrets`, `security-deps` — `razorback:security-review`); `none declared` skips them.

If it fails only on a failure the base already has (all four rules in Step 1 of `SKILL.md`), show the failure with its base evidence and offer two choices: a draft PR, or keep the branch. Do not offer a merge.

If it fails in any other way, show the failures and stop:

```
Branch verification failing (<N> failures). Must fix before completing:
[failures]
Cannot proceed with merge/PR until branch verification passes.
```

## Step 2: Determine base branch

Resolve `$BASE_BRANCH` and `$BASE_SHA` with the Autonomous Step 2 lookup chain. Two differences:

1. Capture what Step 5 needs before Step 4 changes branch and directory:
   ```bash
   FEATURE_BRANCH=$(git branch --show-current)
   WORKTREE_PATH=$(git rev-parse --show-toplevel)
   ```
2. Resolution failure is not a blocker. Ask: "This branch split from main - is that correct?" Do not continue until the base is confirmed.

## Step 3: Present options

If the request already names the choice ("push it and open a PR"), do that and skip the menu. Discard still needs the typed confirmation. Otherwise present exactly these 4 options, no explanation:

```
Implementation complete. What would you like to do?

1. Merge back to <base-branch> locally
2. Push and create a Pull Request
3. Keep the branch as-is (I'll handle it later)
4. Discard this work

Which option?
```

## Step 4: Execute choice

In a linked worktree the base is checked out elsewhere, so options 1 and 4 run from that checkout: `cd` there instead of `git checkout <base>`, and delete the feature branch only after Step 5 removes the worktree.

| Option | Commands | Then |
|--------|----------|------|
| 1. Merge locally | `git checkout <base>` → `git pull` → `git merge <feature>` → if the merge fast-forwarded to the HEAD Step 1 verified, cite that ledger entry; otherwise `<branch-gate command>` once → if green, `git branch -d <feature>`; if red, do not push: repair it, or show the failure and ask before you undo the merge | Step 5 |
| 2. Push + PR | `git push -u origin <feature>` → `gh pr create --base "$BASE_BRANCH" --title "<title>" --body "<Summary bullets + Test Plan checklist>"`; if `gh` fails, walk the Autonomous Step 6 forge ladder | Keep worktree until the PR merges, then After the merge in `SKILL.md` |
| 3. Keep as-is | Report: "Keeping branch <name>. Worktree preserved at <path>." | Keep worktree |
| 4. Discard | Show branch, commit list, and worktree path. Require the user to type `discard`. Then `git checkout <base>` → `git branch -D <feature>` | Step 5 |

## Step 5: Cleanup worktree (Options 1 and 4)

Use `$WORKTREE_PATH` and `$FEATURE_BRANCH` from Step 2. Re-deriving them after the checkout names the wrong branch and the cleanup silently no-ops.

```bash
git worktree list | grep "$WORKTREE_PATH"
```

If listed **and** the provenance rule below says it is yours:

```bash
git worktree remove "$WORKTREE_PATH"
```

**Provenance rule:** canonical definition in `razorback:using-razorback` `references/source-control-hygiene.md`. A worktree is yours to remove when this run created it, or when its path lies under a razorback-managed location — `.worktrees/`, `worktrees/`, or `~/.config/razorback/worktrees/<project>/` — the locations `razorback:using-git-worktrees` Step 1 creates. Any other worktree belongs to the host or the user: leave it and report its path.

**If removal is refused** (`contains modified or untracked files`): the
worktree holds files that exist nowhere else — uncommitted plans, notes,
or scratch work. Never `--force` on your own initiative. Show the user
what is at stake:

```bash
git -C "$WORKTREE_PATH" status --porcelain -uall
```

Ask:
1. Commit them to <branch> before cleanup
2. Move them into <main repo root>
3. Delete them (unrecoverable)

Carry out the choice, then remove the worktree.

Report: "Removed worktree $WORKTREE_PATH for branch $FEATURE_BRANCH."

## Step 6: Reconcile remaining source-control state

Run Check B of the `razorback:using-razorback` skill's `references/source-control-hygiene.md`. Report one line per outstanding item (dirty worktree, branch with commits absent from the base and from any PR opened here). Land it or name it; never report "done" with state unaccounted for.

## Quick reference

| Option | Merge | Push | Keep Worktree | Cleanup Branch |
|--------|-------|------|---------------|----------------|
| 1. Merge locally | Yes | - | - | Yes |
| 2. Create PR | - | Yes | Yes | - |
| 3. Keep as-is | - | - | Yes | - |
| 4. Discard | - | - | - | Yes (force) |

## Common mistakes

| Mistake | Fix |
|---------|-----|
| "What should I do next?" | Present exactly the 4 options |
| Removing the worktree on Option 2 or 3 | Cleanup only for Options 1 and 4 |
| Discard without confirmation | Require the typed `discard` |
