---
name: using-git-worktrees
description: Creates an isolated git worktree with a verified clean baseline after checking existing worktrees and branches. Use when starting isolated feature work or before executing a plan. Not for quick fixes (razorback:fixing-small-issues).
---

# Using Git Worktrees

Detect existing isolation first. Then use native tools. Then fall back to git. Never fight the harness.

**Announce at start:** "I'm using the using-git-worktrees skill to set up an isolated workspace."

**Not for:** quick-fix work (razorback:fixing-small-issues runs on the current checkout), a session already inside a linked worktree (Step 0 skips creation), or small same-session work where the user explicitly consented to a plain feature branch.

## Step 0: Detect existing isolation

```bash
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)
git rev-parse --show-superproject-working-tree 2>/dev/null   # a path means submodule, not worktree
```

- `GIT_DIR != GIT_COMMON` and not a submodule → already in a linked worktree. Report "Already in isolated workspace at `<path>` on branch `<name>`" (or "detached HEAD, externally managed; branch creation needed at finish time"). Skip to Step 2. If this session already ran setup and the baseline in this worktree, stop here: neither runs again.
- Otherwise → normal checkout. Continue to Step 0b.

## Step 0b: Inventory Existing Worktrees and Branches

Step 0 answers "am I isolated?"; this step answers "what else is outstanding?". Run Check A of the `razorback:using-razorback` skill's `references/source-control-hygiene.md`:

```bash
git worktree list
git -C <each listed path> status --short --branch
git branch --no-merged <base-branch>
git log --oneline <base>..<branch>      # per other worktree / unmerged branch; empty means merged
```

**Report what you found before creating anything**, one line per item:

```
Existing worktrees: <path> on <branch> — <N unmerged commits | clean, merged | dirty (<M> files)>
```

Then choose and say which:

| Choice | When | Action |
|--------|------|--------|
| Continuation | New work builds on an unmerged branch | Branch from that branch or reuse its worktree; a sibling cut from base cannot see its code |
| Sibling | New work is independent | Create the worktree; state that the outstanding work stays outstanding |
| Reuse | An existing worktree matches this task | Use it; no second one |

Finding stranded work does **not** block worktree creation, and it is not a blocker-taxonomy stop. It obliges disclosure. Worktrees outside razorback-managed locations belong to the user: report them; never remove or reuse them without saying so.

## Step 1: Create isolated workspace

### 1a. Native worktree tools (preferred)

If the harness offers a worktree tool (`EnterWorktree`, `WorktreeCreate`, a `/worktree` command, a `--worktree` flag), use it and skip to Step 2. `git worktree add` beside a native tool creates state the harness cannot see. These tools often cut from the default branch. For a Continuation, run `git merge --ff-only <chosen branch>` in the new worktree before any edit; if that fails, remove the new, still empty worktree with the same tool and use 1b. For a Sibling whose base is not the default branch, check that HEAD is the base (`git merge-base --is-ancestor <base> HEAD`); if not, use 1b.

### 1b. Git worktree fallback

Directory priority (an explicit user preference always wins):

1. A worktree directory declared in the agent's instructions or in CLAUDE.md (`grep -i "worktree.*director" CLAUDE.md`).
2. Existing project-local `.worktrees/` (preferred) or `worktrees/`; `.worktrees/` wins if both exist.
3. Existing global `~/.config/razorback/worktrees/$project` (`project=$(basename "$(git rev-parse --show-toplevel)")`).
4. Default to `.worktrees/` at the project root. Do not stop to ask.

Project-local directories MUST be ignored before creation; global directories need no check. Check the directory you chose, not a sibling:

```bash
git check-ignore -q "$WORKTREE_DIR"    # $WORKTREE_DIR = .worktrees or worktrees, the one chosen above
```

If not ignored: add `/$WORKTREE_DIR/` to the file that `git rev-parse --git-path info/exclude` names. It is local, so nothing is committed to the current branch.

```bash
# $path = <location>/$BRANCH_NAME; $START = the chosen branch (Continuation) or the base branch (Sibling)
git worktree add "$path" -b "$BRANCH_NAME" "$START"
cd "$path"
```

**Sandbox fallback:** if `git worktree add` fails with a permission error, say the sandbox blocked worktree creation, work in the current directory, and run setup and baseline there.

## Step 2: Project setup

Run the project-documented setup command (repo docs, scripts, CI metadata, manifest). No guidance → ecosystem detection, and record the choice.

## Step 3: Verify clean baseline

Run the project-defined baseline or smoke scope. A slow suite (browser, end-to-end, real database, or anything longer than a few minutes) is not a baseline: it runs once, at the branch gate.

- A failed baseline is evidence to investigate, not an automatic blocker. Diagnose it first. Repair a relevant, recoverable failure when the approved task safely covers it, then rerun the baseline.
- If the failure is unrelated and cannot be repaired within scope, record its command and evidence. Continue only when an isolated affected-change check proves the task; otherwise stop under the blocker taxonomy. An isolated check does not waive a required branch gate. Do not proceed to a normal publication with a failing required gate: `razorback:finishing-a-development-branch` Step 1 decides: at most a draft PR, and only for a failure the base already has.
- Treat the failure as unresolvable only after reasonable recovery paths are exhausted. Do not call the first failure unrecoverable.
- No automated suite (docs, skills, config-only repos) → skip; report "manual-verify-only" and list the checks a reviewer would run instead.
- Passes → report:

```
Worktree ready at <full-path>
Baseline verification passing (<N> checks, 0 failures)
Ready to implement <feature-name>
```

## Quick reference

| Situation | Action |
|-----------|--------|
| Already in linked worktree | Skip creation (Step 0) |
| In a submodule | Treat as normal repo (Step 0) |
| Sibling worktree unmerged or dirty | Report, then continuation / sibling / reuse (Step 0b) |
| Native worktree tool available | Use it (Step 1a) |
| Directory not ignored | Add to the local `info/exclude` (Step 1b) |
| Permission error on create | Sandbox fallback, work in place |
| Baseline fails | Diagnose and recover; record unrelated failures and prove the affected change in isolation, or stop if reliable verification remains blocked |

## Red Flags

**Never:**
- Create a worktree without running the Step 0b inventory first
- Create a worktree silently beside another worktree that holds unmerged or uncommitted work
- Cut a sibling worktree from the base when the new work builds on an unmerged branch
- Remove or reuse a worktree outside a razorback-managed location without saying so
- Create a worktree when Step 0 detects existing isolation
- Use `git worktree add` when you have a native worktree tool (e.g., `EnterWorktree`). This is the #1 mistake — if you have it, use it.
- Create worktree without verifying it's ignored (project-local)
- Skip baseline verification
- Skip diagnosis or recovery of a failed baseline
- Treat an isolated affected-change check as permission to publish with a failing required branch gate (the finish skill decides that, from its own check on the base)
- Stop to ask for a worktree directory preference (default to `.worktrees/`)

## It's working if

- Step 0 and Step 0b ran before anything was created, and the report names the choice (continuation / sibling / reuse).
- The worktree came from the native tool wherever one exists.
- Baseline passed after any relevant recovery, or an unrelated failure is recorded with a passing isolated affected-change check. If no automated suite exists, report manual-verify-only and why. Preserve the required branch-gate publication boundary.

## Integration

**Called by:** razorback:brainstorming, razorback:subagent-driven-development, razorback:executing-plans — REQUIRED before executing tasks. **Escape hatch:** the user can opt out with explicit consent for small, same-session work on a feature branch; record the consent.

**Never called by:** razorback:fixing-small-issues. Quick-fix-tier work happens on the current checkout by policy — no worktree, no baseline verification, and no consent question needed.

**Pairs with:** razorback:finishing-a-development-branch — cleanup after work completes.
