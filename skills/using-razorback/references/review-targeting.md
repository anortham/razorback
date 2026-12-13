# Review Targeting

Use the same directory for the policy check, snapshot and diff. Set DIR to
the selected repository. Set SCOPE from the skill argument and USER_BASE
from the requested base. Run this before the provider recipe in the same shell.

```bash
DIR="${DIR:-$(git rev-parse --show-toplevel)}" || exit 1
SCOPE="${SCOPE:-auto}"
USER_BASE="${USER_BASE:-${PLAN_BASE:-}}"
TARGET="Requested scope $SCOPE at $(git -C "$DIR" rev-parse --short HEAD)" || exit 1
```

Pass these arguments to prepare-review-bundle, never to the reviewer CLI.

- --scope auto selects the working tree only for a net tracked change against HEAD.
  Untracked files alone or a missing index keep branch scope. Never stage them for a review.
- --scope working-tree combines staged and unstaged changes in a temporary index.
  The diff and exported files use that same tree. The user's index stays intact.
  Git LFS uses temporary storage. Other configured clean filters can still have side effects.
  A branch base does not apply to this scope.
- --scope branch compares the pinned HEAD with its merge base.
- --base selects the target. Use the plan's release branch even if main exists.
  For a named branch, prefer the local origin tracking ref over the local branch.
  Without a name, use origin/HEAD, then local main or master. No fetch runs.
  Pre-merge review and publication use the same resolver.
- An empty diff stops dispatch. Report the empty scope. Do not claim a review.

**Execution mode** — use SHORTSTAT and REVIEW_SCOPE returned by the bundle helper.

Decide:

- **Tiny** (≤ 2 files, < ~200 lines): foreground. Return the result inline.
- **Anything else, or unclear**: launch with
  `Bash({command: ..., run_in_background: true})`. Tell the user "<reviewer>
  review running in the background; a deep review on a large diff often runs
  10-20+ minutes" and use `Monitor` on the returned shell ID to fetch output
  later.

This heuristic picks where output lands. It never narrows what the reviewer
looks at — a large diff goes to the background whole, not split. Set the Bash
timeout to the 30-minute failsafe either way; a long-running review is working,
not stuck.

`--wait` forces foreground; `--background` forces background. Otherwise apply
the heuristic and announce the chosen mode in one sentence.
