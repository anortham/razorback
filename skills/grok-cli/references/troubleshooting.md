# Grok CLI — Sessions & Troubleshooting

## Sessions and Other Projects

Sessions persist by default (no ephemeral flag). Conversation follow-ups
(never extra campaign calls) resume with `-c` (boolean) or `-r [<ID>]`; neither
takes the prompt, so always pair with `-p` or `--prompt-file`, else Grok opens
the interactive TUI (`Device not configured (os error 6)` or a hang):

```bash
grok -r <SESSION_ID> -p "$REDACTED_PROMPT" --always-approve < /dev/null
grok -c --prompt-file "$REDACTED_PAYLOAD_FILE" --always-approve < /dev/null
```

`--fork-session` forks instead of reusing the id. Omit `--sandbox` on resume
(`cannot resume this session under sandbox profile 'X'`). `grok sessions list`
/ `grok sessions search <q>` find sessions; `grok export` dumps a transcript.
Other project: `--cwd ~/source/other-project`; Grok inherits that project's
`AGENTS.md`/`CLAUDE.md`, skills, and MCP servers (no isolation flag).

## Error Handling

- **Not logged in**: only `You are not authenticated.` plus a missing
  `~/.grok/auth.json`. Classify every other `grok models` result per Pre-flight
  Check in `SKILL.md`; a missing binary (`~/.local/bin/grok`,
  `~/.grok/bin/grok`) is not logout.
- **`Custom sandbox profile '<name>' not found`**: not a built-in and not in
  `~/.grok/sandbox.toml`; Grok refuses to start rather than run unsandboxed.
- **Sandbox startup failure before a session**: `sandbox profile resolve
  failed`, `runtime-socket`, an unreadable `/run/podman/podman.sock` or other
  runtime sockets, `denied paths unprotected`, or missing or unusable `bwrap`
  are pre-session host/sandbox failures, not a model crash and not
  `permission_cancelled`. Do not auto-retry in the same review campaign: the
  failed CLI call consumes the campaign invocation, so close the campaign as
  blocked. Only a new explicit user-approved campaign may use `--sandbox off`;
  warn that kernel filesystem and child-network enforcement are disabled, and
  keep the read-only tool allowlist `--tools "Read,Grep,Glob"`.
- **`a value is required for '--single <PROMPT>'`**: drop `-p`;
  `--prompt-file` is complete on its own.
- **`Error: max turns reached`**: a `--max-turns` value was set; remove it.
- **Permission cancellation** (session `events.jsonl` shows
  `permission_resolved` → `decision: cancelled`, `turn_ended` with
  `cancellation_category: permission_cancelled`): missing `--always-approve`.
  Fix the invocation before starting a campaign; do not spend a continuation
  on it.
- **Empty / placeholder output**: exit status, tool use, and future-tense
  plans are not completion evidence; only `validate-review-output RESULT_FILE`
  is. A standalone campaign gets the one same-session continuation only when
  a session was created.
- **Rate limit**, **timeout tripped**: see
  [`shared-cli-review.md`](../../codex-cli/references/shared-cli-review.md). Do not re-run a burned attempt.
