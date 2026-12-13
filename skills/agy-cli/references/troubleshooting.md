# Antigravity CLI — Sessions & Troubleshooting

## Sessions and Other Projects

- agy saves conversations by default. Continue the latest:
  `agy -c -p "$REDACTED_PROMPT" --dangerously-skip-permissions < /dev/null`;
  by id: `agy --conversation <ID> -p "$REDACTED_PROMPT" --dangerously-skip-permissions < /dev/null`
  (`-r` and `--resume` are aliases for `--conversation` since agy 1.5.16).
  The id is `.conversation_id` in the JSON envelope. agy keeps conversations in
  `~/.gemini/antigravity-cli/conversations`.
- A resumed conversation that had a `--json-schema` turn returns that
  `.structured_output` again on later turns. Read `.response` for the new reply.
- Other project: `cd` into it; agy reads its `AGENTS.md` / `GEMINI.md`.

## Error Handling

- **`jetski: no output produced — a tool required the ... permission that headless mode cannot prompt for`**:
  add `--dangerously-skip-permissions`. agy exits 0 with this message, so an
  exit status of 0 does not prove that a reply exists.
- **`connecting to sandbox server: ... connection reset by peer`** on each
  shell command: seen on agy 1.5.18 with `--sandbox --settings` and no
  `--dangerously-skip-permissions`. Add the flag.
- **`Permission denied for write_file(...). Matches user-configured deny rule`**
  in a second opinion or review: the read-only deny rule did its work.
- **`warning: --mode plan has no effect while slash command expansion is disabled`**:
  remove `--mode plan`; it is not a read-only control.
- **Schema 400 `review_completed.enum[0]: cannot be empty`** (older agy
  versions): sanitize the schema with the `jq` filter in Defaults.
- **`flag needs an argument: -p`**: you combined `-p` with redirected stdin.
  Omit `-p` when piping; use `-p "$PROMPT" < /dev/null` for a string.
- **Not installed**: `command -v agy` fails and `~/.local/bin/agy` is missing.
- **Empty output**: check stderr and `~/.gemini/antigravity-cli/cli.log`.
- **Rate limit / quota**, **timeout tripped**: see
  [`shared-cli-review.md`](../../codex-cli/references/shared-cli-review.md). Do not re-run a burned attempt.
