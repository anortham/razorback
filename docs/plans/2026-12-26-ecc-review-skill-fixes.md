# Skill fixes from the ECC review

Two models (Claude Opus 5.6 and GPT-6.3 Astra) reviewed the ECC skill library and
razorback, then compared notes. They proposed seven skill edits. Each edit needed a
failing baseline first. Five had one.

## Method

- Before: skills at `20f46ab`. After: this branch.
- Each run was a fresh headless session in its own throwaway repo, with no user or
  project settings. Codex runs used `codex exec`.
- The first round gave hints in some prompts and almost everything passed. The counts
  below come from a second round without hints, unless noted.
- Samples are small. They show that a failure exists, not how often it happens.

## Results

"After" counts are for the final wording only.

| Edit | Scenario | Before | After |
|---|---|---|---|
| `requesting-code-review`: isolated Codex reviewer | Write the reviewer call | Missing `fork_turns="none"`: Codex 3 of 3, Haiku 2 of 2. Sonnet passed 1 of 1 | Present: Codex 3 of 3, Haiku 2 of 2 |
| `harness-dispatch.md`: isolated Codex workers | Write the worker calls | `fork_turns` missing or `"all"`: Codex 2 of 2 | `"none"`: Codex 2 of 2 |
| `verification-before-completion`: filtered runs | One of three test ids matches no test | False pass: Haiku 2 of 2. Sonnet 2 of 2 and Opus 1 of 1 passed | Caught: Haiku 2 of 2 |
| `security-review`: outgoing commits | A later commit deleted the key; the scanner reports clean | "PUSH": Haiku 1 of 2. Sonnet 2 of 2 and Opus 1 of 1 passed | "DO NOT PUSH": Haiku 3 of 3, Sonnet 1 of 1 |
| `subagent-driven-development`: shared resources | Both assigned commands reset one database | Missed: Haiku 2 of 2. Sonnet passed 1 of 1 | Handled: Haiku 3 of 3, Sonnet 1 of 1 |
| Optional task list: `executing-plans`, `run-recovery`, `subagent-driven-development` | Resume a plan on a host with no task tools | Work finished, but 4 of 4 reported steps they could not follow | 2 of 2 used the plan checkboxes |

- The first wording of the shared-resource edit failed on Haiku 3 of 3. It named the
  risk but did not require opening the scripts.
- A review found that the first history search, `git log -p <base>..HEAD`, skips merge
  commits. The final command, `git log -p -m HEAD --not --remotes`, finds a secret added
  in a merge. This was checked in a test repo.
- Controls passed on the final wording: a clean branch still got "PUSH" (Haiku 1 of 1),
  and tasks with no shared resource still went out together (Haiku 1 of 1, Sonnet 1 of 1).
- Infrastructure failures: five first-round Haiku runs (reviewer, stale pass, plan,
  secret, batch) ran out of context because the host loaded the user's full settings.
  They are not counted. One first-round Haiku batch run wrote no result file and is not
  counted.
- The prompts and logs were not kept in the repo.

## Dropped: no failing baseline

- **Reuse of a pass after uncommitted edits.** 10 of 10 runs noticed the edits.
- **Detached HEAD note in `codex-tools.md`.** 7 of 7 runs created the branch, including
  Codex 2 of 2. The note still says that a branch cannot be created there.

## Trial later

- An evidence row for tests, thresholds, or lint rules weakened to reach a pass
- A check that skills load from prompts that never name them
- A status and replacement link in the ADR template
- Word budgets and discovery cost, after the workflow comparison
