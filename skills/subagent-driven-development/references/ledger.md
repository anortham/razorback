# File handoffs, workspaces, and ledger line formats

Part of `razorback:subagent-driven-development`.

## Scripts and file handoffs

Scripts live in this skill's `scripts/` directory (`"$SKILL_DIR/scripts/..."`), not the target repo. They require bash, git, and Node.js on `PATH`.

- Run every helper by its absolute path from the working tree you execute in — never `cd` into the skill directory. Pass `-C DIR` to point a helper at another checkout or worktree.
- Helpers act on the current directory's repository and exit `2` outside a git working tree or before the repo's first commit (a new project needs `git init` and a first commit first).
- `"$SKILL_DIR/scripts/sdd-workspace" PLAN_FILE` prints `<repo-root>/.razorback/sdd/<plan-key>/` (self-ignored via `.gitignore`). Other plans' directories are never yours; a stray `.razorback/sdd/progress.md` at the old flat path is another plan's — leave it and start fresh.
- `"$SKILL_DIR/scripts/task-brief" PLAN_FILE N` writes `task-N-brief.md` under the plan's workspace and prints the path. The worker writes `task-N-report.md` beside it; fix rounds append.
- `"$SKILL_DIR/scripts/review-package" PLAN_FILE BASE HEAD` builds a focused diff for the lead's inline review (no reviewer subagents). For uncommitted `parallel-lead-commit` work, `PLAN_FILE BASE --worktree PATH...` packages the owned files and prints a `snapshot` ID to use as BASE after a fix round.
- `"$SKILL_DIR/scripts/sdd-workspace" --cleanup PLAN_FILE` validates the ledger and removes only known artifacts after `finishing-a-development-branch` reports `Complete`. If it refuses a link, unknown file, or ledger mismatch, report the reason and leave the workspace intact. Never delete a workspace by hand. On `Blocked`, `Partial`, or `Awaiting publication approval`, keep the workspace so a resumed run can read its ledger.

## Ledger line formats

The ledger is `<workspace>/progress.md`; its first line is `# Razorback SDD ledger — plan: <plan file path>`. Trust a ledger only when its first line names this plan file. Commit before you record: every completion line carries a verifiable commit SHA.

- `Task N: complete (commits <base7>..<head7>, Lead inline review clean)` — serial, after the worker commit.
- `Task N: complete (parallel-lead-commit, Lead inline review clean, lead commit <sha7>)` — the lead commits first, then records the SHA.
- `Task N: fix round <R> (<X> addressed, <Y> open — <one-liners>; commits <a7>..<b7>)` (`commits none - parallel-lead-commit` in that mode).
- `Task N: minor (deferred): <one-liner>`; non-Minor out-of-diff observations: `Task N: deferred (<Important|Critical>): <one-liner>`.
- `Task N: not complete (<open Critical or Important finding, unmet criterion, or blocker>)` instead of a completion line; the finish step reads it for the run status.
- `Task N: cap ruling (<contested|real-but-deferred|load-bearing-stop>): <finding> — <reason>`.
- `Ruling: <preflight conflict, parked finding, or breaker adjudication> — <decision>; cost if wrong: <one-liner>`.

`git clean -fdx` deletes the ledger; recover from `git log` and plan checkboxes.
