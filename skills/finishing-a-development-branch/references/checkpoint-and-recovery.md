# Checkpoints, approval-pause resumption, and push recovery

Part of `razorback:finishing-a-development-branch` (Autonomous Mode Steps 4, 4a, and 5). Read this file when saving a checkpoint for an unfinished stop, resuming after Step 4a's publication-approval pause, or recovering from a Step 5 push failure.

## Checkpoint contents and rules (Step 4)

Use these exact contents for every unfinished-work checkpoint (`Blocked`, `Partial`, or `Awaiting publication approval`) when Goldfish is available:

- Pass the absolute project/worktree root as `workspace`.
- Structure the markdown body with **WHAT**, **WHY**, **HOW**, and **IMPACT**:
  - **WHAT:** describe the run and task.
  - **WHY:** describe the unfinished state (and blocker or partial result when applicable).
  - **HOW:** include the workspace-relative report path, plan/task identity, current branch and worktree, source commit actually tested (from the verification ledger, before metadata-only report commits — Goldfish's own commit metadata may describe a later report commit), source-control and test evidence, and publication authority state with its source.
  - **IMPACT:** state the concrete resume action.
- Set the tool's `next` field to that concrete resume action.
- Record the tested source commit in the report's `Tests` entry and checkpoint body from the verification ledger, before metadata-only report commits.

Three rules hold for every checkpoint this skill saves; later steps name only the moment and the `next` value:

- Read the checkpoint response's `Saved:` path and stage that checkpoint artifact with the report (and digest when requested) in the same commit. Do not make a checkpoint-only follow-up commit.
- On a resumed run, compare the latest checkpoint with the report state and authority source. Save a checkpoint only when that durable state changed; an unchanged resume reuses the existing checkpoint.
- If Goldfish is unavailable, the report and git state remain sufficient for recovery.

For `Awaiting publication approval`, call `goldfish:checkpoint` once after rendering the report's waiting status and before committing it or making the request. For `Blocked` or `Partial`, use the same contents and include the blocker or partial result.

## Resuming after publication approval wait (Step 4a)

This applies only to `missing` authority. A declined push is a finished run, not a wait.

1. Recall the checkpoint with the absolute project/worktree root as `workspace`, read its workspace-relative report path, then verify live branch, worktree, HEAD, tested source commit, verification evidence, and authority source before continuing. If Goldfish is unavailable, read the committed report and git state.
2. Preserve every previously authorized entry and its source; update only what the answer grants; record a refusal as `declined`; never repeat granted questions. A checkpoint records prior user-granted authority; it does not grant authority or make implementation approval imply push or PR permission.
3. Choose the status again from the table in Step 3 of the skill, and persist it with the authority metadata updates. Push refused → commit the report and go to Step 7. A run with nothing left to do saves no checkpoint; a `Partial` run saves one that names the open work. When a delegated run becomes `Complete` here, also run the `sdd-workspace --cleanup` step of `razorback:subagent-driven-development`. When the authority state changes to a granted push, save a new checkpoint using the Step 4 checkpoint contents above, with `next` set to the push and the PR (the push only when the PR was refused), before committing the updated report (and digest).
4. Stage the report, checkpoint, and digest together, commit, then run the source-control state check before push. If anything outside `.memories/` changed (other than plan-file checkboxes), rerun the affected branch gate.
5. If authority remains missing, keep `Status: Awaiting publication approval`; do not call the work blocked or failed. An unchanged resume does not create a duplicate checkpoint.

## Push failure recovery ladder (Step 5)

Capture exact output and exit status. On failure, inspect the exact failure and remote branch state before deciding whether to retry:

- **Already landed:** refresh the remote ref and compare with local HEAD; a push that already landed is success.
- **Transient network failure only:** at most two retries with bounded backoff and a fresh remote-state check before each.
- **Auth or permission failure:** do not retry unchanged.
- **Non-fast-forward:** fetch and inspect both histories; reconcile only via an authorized, plan-consistent fast-forward or ordinary merge/rebase into the feature branch. Any reconciliation that changes HEAD invalidates prior evidence: rerun Step 1's affected gate, Step 2a, and the authority check before retrying.
- **History rewriting:** returns to the approval boundary. Never force push.

Declare a blocker only after these paths are exhausted: record the blocker and diagnostics in the report, add a checkpoint before committing if Goldfish is available, set `Status: Blocked`, emit the terminal pointer, exit.
