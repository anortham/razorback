# Checkpoint policy

Shared by `razorback:executing-plans` and `razorback:subagent-driven-development`.

Write a `goldfish:checkpoint` only when it carries information a later session needs: a consequential decision (with the rejected alternative), a surprising failure with evidence, or unfinished work that needs a handoff. When a checkpoint is warranted for a commit, write it before that commit and explicitly stage the checkpoint artifact with the files that commit owns. Routine commits and phase boundaries need no checkpoint. If Goldfish is unavailable, record the same facts in the plan, the ledger, or the run report.

## Handoff moments

1. **Likely context loss** — before compaction or a session end with work unfinished: current task, decisions made, next step, branch and worktree path. A multi-phase plan runs in one worktree by default; a phase that opens its own runs Step 0b of `razorback:using-git-worktrees` first.
2. **Pre-review** — before pre-merge external review begins (if a reviewer was chosen): reviewer choice, diff range, verification strategy, the immutable REVIEW CAMPAIGN setup and current counters.
3. **Post-review** — after pre-merge external review completes: findings, classifications, fix commits, and the terminal `REVIEW CAMPAIGN STATUS` block.

`razorback:finishing-a-development-branch` owns the checkpoint of an unfinished stop at the end of the run. A run that ends with an open PR saves no further checkpoint.

## Rules

- Save another checkpoint only when durable task state changes; an unchanged resume does not create a duplicate checkpoint.
- Never create a checkpoint-only follow-up commit; it would need another checkpoint and recurse.
- A checkpoint is a fast, non-blocking memory write — never a stop, a review gate, or a reason to ask the user anything. A phase boundary is not a stop: finishing a phase never means pausing for confirmation. Write it and immediately continue.

## Delegated runs (subagent-driven-development only)

In `parallel-lead-commit`, workers neither checkpoint nor commit; the lead owns both.
