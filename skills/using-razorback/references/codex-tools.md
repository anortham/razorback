# Codex Tool Mapping

## Contents

- Subagent dispatch
- External model CLI waiting
- Goldfish MCP
- Environment detection for worktrees

Razorback skills use Claude Code tool names. Map them to Codex equivalents:

| Skill references | Codex equivalent |
|-----------------|------------------|
| `Task` / `Agent` tool (dispatch subagent) | `spawn_agent(task_name=..., message=...)` (returns agent ID; see [Subagent dispatch](#subagent-dispatch)) |
| Multiple `Task` calls (parallel) | Multiple `spawn_agent` calls in the same turn |
| Task follow-up / resume | `followup_task(target=<agent-id>, message=...)` (new task) or `send_message(target=<agent-id>, message=...)` |
| Wait for worker activity | `wait_agent(timeout_ms=...)`; wakeups may be a message, timeout, or completion, so inspect the returned status or completion payload before treating the worker as done |
| Cancel / list agents | `interrupt_agent(target=<agent-id>)` / `list_agents(...)` |
| `TodoWrite` / `TaskCreate` / `TaskUpdate` | Use an available durable plan, checklist, or execution ledger; do not invent a planning tool absent from the live session |
| `Skill` tool | Read the skill's `SKILL.md` in full at the path in the skill list, then follow it |
| `Read`, `Write`, `Edit` / `Bash` | Native file tools / native shell tools |

Codex's collaboration surface varies across versions and hosts. **Trust the live callable tool schemas in your session over this table.** Map by capability (dispatch / follow-up / wait / cancel / list), pass only parameters exposed in the live schema, and do not infer missing tools or arguments.

## Subagent dispatch

See `using-razorback/SKILL.md` for the shared execution model: one coherent task runs directly; delegated plans (`subagent-driven-development`, `dispatching-parallel-agents`) use Codex's multi-agent tools when exposed in the live session, and `executing-plans` otherwise. Do not infer config flags or CLI version remedies when collaboration tools are absent.

### Dispatching implementers

Worker prompts live in the skills: [`implementer-prompt.md`](../../subagent-driven-development/implementer-prompt.md) and [`fix-prompt.md`](../../subagent-driven-development/fix-prompt.md) (`spec-reviewer-prompt.md` and `code-quality-reviewer-prompt.md` are lead inline checklists, never dispatched).

1. Read the prompt file and fill placeholders (task spec, file ownership, evidence directives).
2. Set a model or role override only when explicitly wanted and exposed by the live schema; otherwise use the harness default.
3. Spawn the worker with only live-schema parameters:

```
spawn_agent(task_name="task-N-<slug>", message=<filled prompt>, fork_turns="none")
```

Model choice is left to the lead agent; razorback requires no model table or per-task override.

- **Context isolation:** pass `spawn_agent {fork_turns: "none"}` for a clean child context, and put the needed facts and file paths in the message. The default `"all"` copies the full transcript: about 116k uncached tokens on the first call, against 5k. Use a small number only when recent turns matter. `agent_type` works with `fork_turns="none"` and with a full-history fork, so a role is no reason to copy the conversation.
- **Resumes and lifecycle:** on V2, resume with `followup_task(target=<agent-id>, message=...)` (delivers the message, triggers a turn, and reloads evicted children). V2 has no `close_agent`—finished children are evicted automatically when slots are needed. Only V1 sessions have `close_agent` (close implementers after review passes).
- **Model overrides:** every `spawn_agent` call that sets `model` MUST also set `reasoning_effort` explicitly; setting `model` alone silently resets reasoning effort to that model's default. Optional machine backstop in `~/.codex/config.toml`:
  ```toml
  [agents]
  default_subagent_model = "<a mid-tier model from your spawn allowlist>"
  default_subagent_reasoning_effort = "medium"
  ```

### Waiting on children

`wait_agent` is an event subscription, not a poll: a long wait wakes immediately on child mailbox activity with the same latency as a short one, without wasting tool calls or context rebills.

- While you have local work, do not call `wait_agent`; completed answers arrive in your mailbox on your next turn.
- When idle with children running, wait in bounded stretches: `wait_agent` with `timeout_ms` 300000-600000 (5-10 minutes). Never stack polls shorter than 5 minutes.
- Completion mail does not wake an idle controller on its own; covering that idle window is `wait_agent`'s only job.

### Parallel safe batches

When an approved plan approves a batch, multiple eligible safe tasks mean multiple `spawn_agent` calls in the same turn—no extra approval is needed. Do not serialize a safe batch just because it feels simpler; serializing requires a recorded dependency or tool limitation.

### Message framing

`message` is user-level input, not a system prompt. Use task-delegation framing ("Your task is..." over "You are..."), wrap instructions in XML tags, and end with an explicit execution directive:

```
Your task is to perform the following. Follow the instructions below exactly.

<agent-instructions>
[filled prompt content]
</agent-instructions>

Execute this now. Output ONLY the structured response following the format
specified in the instructions above.
```

## External model CLI waiting

When a skill launches another model CLI (`cursor-agent -p`, `claude -p`, `codex exec`), run it as a foreground command and let it finish—do not narrate elapsed time, guess why it is slow, or repeat status checks.

If a Codex shell tool returns a running session early, do not send speculative progress updates. Poll no more often than every 2 minutes unless the CLI emits actionable output or the user asks for status. Prefer a quiet wait via an empty `write_stdin` call with `yield_time_ms=300000`, then inspect the final output, diff, and verification results after exit.

## Goldfish MCP

Goldfish MCP is optional: when available, razorback uses it for decision/handoff checkpoints and recall; without it, the plan, ledger, and git state carry recovery.

## Environment detection for worktrees

Before creating worktrees or finishing branches, inspect git state with read-only commands:

```bash
GIT_DIR=$(cd "$(git rev-parse --git-dir)" 2>/dev/null && pwd -P)
GIT_COMMON=$(cd "$(git rev-parse --git-common-dir)" 2>/dev/null && pwd -P)
BRANCH=$(git branch --show-current)
```

- `GIT_DIR != GIT_COMMON` -> already in a linked worktree (skip creation).
- Empty `BRANCH` -> detached HEAD (cannot branch, push, or open a PR here).

If the sandbox blocks branch/push operations, commit locally and hand off suggested branch names, commit messages, and PR text for the user's local checkout.
