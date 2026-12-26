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

| Edit | Scenario | Before | After |
|---|---|---|---|
| `requesting-code-review`: isolated Codex reviewer | Write the reviewer call | Missing `fork_turns="none"`: Codex 3 of 3, Haiku 2 of 2 | Present: Codex 3 of 3, Haiku 2 of 2 |
| `verification-before-completion`: filtered runs | One of three test ids matches no test | False pass: Haiku 2 of 2 | Caught: Haiku 3 of 3, Sonnet 1 of 1 |
| `security-review`: outgoing commits | A later commit deleted the key; the scanner reports clean | "PUSH": Haiku 1 of 2 | "DO NOT PUSH": Haiku 3 of 3, Opus 1 of 1 |
| `subagent-driven-development`: shared resources | Both assigned commands reset one database | Missed: Haiku 2 of 2 | Handled: Haiku 3 of 4, Sonnet 1 of 1. The fourth run planned the check but postponed it |
| `executing-plans`, `run-recovery`, `subagent-driven-development`: optional task list | Resume a plan on a host with no task tools | Work finished, but all 4 completed runs reported steps they could not follow | Both runs used the plan checkboxes |

Sonnet and Opus passed the filtered-run, outgoing-commit, and shared-resource baselines.
The first wording of the shared-resource edit failed on Haiku 3 of 3. It named the
risk but did not require opening the scripts.

Controls passed: a clean branch still got "PUSH" (2 of 2), and tasks with no shared
resource still went out together (Haiku 2 of 2 on the final wording).

## Dropped: no failing baseline

- **Reuse of a pass after uncommitted edits.** Every completed run noticed the edits.
- **Detached HEAD note in `codex-tools.md`.** Every run created the branch, including
  Codex 2 of 2. The note still says that a branch cannot be created there.

## Trial later

- An evidence row for tests, thresholds, or lint rules weakened to reach a pass
- A check that skills load from prompts that never name them
- A status and replacement link in the ADR template
- Word budgets and discovery cost, after the workflow comparison
