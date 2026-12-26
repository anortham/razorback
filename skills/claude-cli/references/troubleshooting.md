# Claude CLI — Sessions & Troubleshooting

## Sessions and Other Projects

- Persistent session: drop `--no-session-persistence` and keep `--output-format json`; save the
  result's `session_id`. Follow up with `claude -p --resume "$SESSION_ID" < "$REDACTED_PAYLOAD_FILE"`
  (redact each follow-up prompt the same way).
- Other project: `cd ~/source/other-project` first. The reviewer sees that
  project's `CLAUDE.md`, hooks, plugins, and MCP config (no `--bare`); weigh
  that when judging independence. Pre-merge review uses `--safe-mode` when
  those inputs must be reduced.
- Self-review with razorback skills: add `--plugin-dir <path-to-razorback>`.

## Error Handling

- **Not installed**: `claude --version`; install with
  `npm install -g @anthropic-ai/claude-code`.
- **Auth expired**: `claude auth status` exits non-zero; user runs
  `claude auth login`.
- **Old recipe with `--bare`**: remove the flag and retry.
- **Windows hang, no output**: stdin stayed open. Kill the process; re-run
  with the redirect.
- **Flag missing from `--help`**: probe with a missing-argument call before
  concluding it was removed.
- **Schema or completion violation**: `validate-review-output` rejected the
  result; the invocation is consumed. Do not narrow the diff or retry inside
  the same campaign.
- **Rate limit**, **timeout tripped**, **empty output**: see
  [`shared-cli-review.md`](../../codex-cli/references/shared-cli-review.md). Do not re-run a burned attempt.
  One exception: `razorback:pre-merge-review` Step 3 allows one retry per campaign.
