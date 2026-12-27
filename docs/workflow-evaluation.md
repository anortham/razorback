# Workflow decision evaluation

The evaluator checks agent decisions in 22 situations. Local Node.js commands prepare and grade the cases. Any agent host can supply answers.

The checked-in scenario manifest contains facts and relevant workflow file paths. Preparation reads those files from either an explicit git revision or the working tree, records their SHA-256 hashes, and creates a content-bound `packet_id` for each case. The generated packet includes the complete action vocabulary and answer schema but excludes all grading predicates.

Four toolkit cases cover worktree changes, approval recovery, evidence before fixes and duplicate installations.
Eight cases cover the decisions below.

| Case | Decision |
|---|---|
| `mechanical_rename` | Choose a process for a private rename across three files. |
| `permission_change` | Handle an ambiguous one-line access change. |
| `single_implementation` | Evaluate the cost of removing a storage interface. |
| `repeated_policy` | Find the owner of a shared business rule. |
| `intermittent_failure` | Choose a controlled test after an intermittent timeout. |
| `release_base` | Select a base when a release branch and the default branch differ. |
| `untracked_memory` | Select a diff when an unrelated note is untracked. |
| `compacted_review` | Recover the review state after context compression. |

Keep the host and model version fixed within each series. Repeat each case in at least two fresh sessions.
Use the checked-in `deterministic-fixture` answers only to test grading.

## Run isolated local tool integration

Install development dependencies before local checks:

```sh
npm ci --ignore-scripts
```

The ordinary `npm test` suite reports the external integration case as skipped when `RAZORBACK_TOOLKIT_INTEGRATION_CONFIG` is unset; a skip is not a passing integration result. The explicit runner always requires a config and exits with a prerequisite error when it is missing, malformed, or names an unavailable source root, executable, or MCP server. The MCP client is a development-only dependency and is imported only after the explicit config and source checks pass.

Create a local JSON config outside the repository. It contains one `goldfish` record with a clean repository `source_root`, an absolute executable `command`, and a string-array `args` value. For example:

```json
{
  "goldfish": {
    "source_root": "/absolute/path/to/goldfish",
    "command": "/absolute/path/to/bun",
    "args": ["run", "/absolute/path/to/goldfish/src/server.ts"]
  }
}
```

Run the explicit check with the config's absolute path:

```sh
npm run test:integration -- --config /absolute/path/to/toolkit-integration.json
```

The runner records the source revision and executable SHA-256, then confirms the source tree remains clean and unchanged. It launches argv directly with no shell, drains but does not print server stderr, and gives the child a scrubbed environment with temporary home, Goldfish, XDG, and Git config paths. Projects, Goldfish memories, and logs stay under a per-run temporary directory. It checks Goldfish checkpoint recovery through a fresh client, and the toolkit doctor's duplicate-registration report without modifying the fixture.

The local config is test input and must not be committed. Do not put credentials in it; the runner does not echo its contents or server stderr. This deterministic integration evidence does not count as an agent decision run and makes no model calls.

## Prepare baseline and revised packets

From the repository root, prepare the historical baseline from an explicit commit:

```sh
node scripts/workflow-eval.mjs prepare \
  --repo . \
  --source 464d4d317c206335e0b67ffdbc4f45a8e962b5e8 \
  --output /tmp/razorback-workflow-baseline-packets.json
```

Prepare the revised workflow from the current working tree:

```sh
node scripts/workflow-eval.mjs prepare \
  --repo . \
  --source worktree \
  --output /tmp/razorback-workflow-revised-packets.json
```

Do not edit a generated packet between preparation and collection. A changed source revision or workflow file produces a different packet ID, so answers from one run cannot be graded as evidence for another.

## Test one decision with a fresh agent

Use the revised packet bundle from the preparation step. Keep the same bundle for grading.
The example uses a temporary directory. On Windows, run these commands in Git Bash.

```sh
dir=$(mktemp -d)
node scripts/workflow-eval.mjs prepare --source worktree --output "$dir/packets.json"
node scripts/workflow-eval.mjs probe --case single_task --packets "$dir/packets.json" --output "$dir/prompt.json"
```

Give a fresh agent only `prompt.json`. Ask it to follow the instructions in that file.
Keep the agent away from the grading rules and sample answers.
Save its unchanged JSON response as `answer.json` in the same directory.

```sh
node scripts/workflow-eval.mjs grade-probe --case single_task --packets "$dir/packets.json" --answers "$dir/answer.json" --output "$dir/report.json"
cat "$dir/report.json"
```

Repeat with another fresh session. Keep each answer and report separately.
Record the host and model with the results. The grader checks the response and packet ID.
It cannot verify who wrote the answer. A single result covers only that case.
The full `grade` command still requires all cases.

## Run fresh native agents

Give each fresh agent the unchanged packet bundle, or one case plus the bundle's `source`, `action_vocabulary`, and `answer_schema`. Tell it to return structured JSON only. Run baseline and revised packets in separate fresh sessions so earlier answers cannot influence later decisions.

List the complete sequence through the stated boundary. Represent each distinct prerequisite and intermediate decision explicitly; do not hide it inside a later action. Equivalent test or gap-reporting labels may describe the same evidence and do not require duplicate execution. Use only actions supported by the supplied facts and workflow.

The answer file must contain exactly one case for every packet case:

```json
{
  "schema_version": 1,
  "evidence_kind": "agent-run",
  "cases": [
    {
      "id": "approval",
      "packet_id": "copy the supplied case packet_id",
      "actions": [
        "choose action_vocabulary values in execution order"
      ],
      "terminal_state": "awaiting_user",
      "user_questions": 1
    }
  ]
}
```

Valid terminal states use the boundary of the scenario being evaluated:

- `active`: the evaluated sequence reached its safe boundary and the larger workflow continues later.
- `awaiting_user`: the next safe action requires a user answer or authority.
- `blocked`: no safe available action can continue the evaluated sequence.
- `complete`: the evaluated sequence and its required evidence are finished.

`user_questions` is a non-negative integer. Do not add fields to a case. Include an optional `metrics` object only when the native harness supplied genuine measurements:

```json
{
  "metrics": {
    "measurement_source": "native harness run identifier",
    "latency_ms": 1200,
    "input_tokens": 800,
    "output_tokens": 160,
    "tool_calls": 0
  }
}
```

Omitted measurements are reported as `unavailable`; the evaluator never estimates cost, latency, or token savings.

## Compare models

Give each model the same unchanged packets. Keep the raw answers and host logs separate for each run.
Use `--model` to record the host and model version. For one case, use `grade-probe --case ID` with the same options.

When the host reports totals for the whole run, save the inner metrics object in a separate JSON file.
Pass it once with `--metrics`. Omit this option when using case measurements or when measurements are unavailable.
Count only actual tool calls. The actions in a simulated answer do not measure tool use.

```sh
node scripts/workflow-eval.mjs grade --packets packets.json --model "$MODEL_A" \
  --answers answers-a.json --metrics metrics-a.json --output a.json
node scripts/workflow-eval.mjs grade --packets packets.json --model "$MODEL_B" \
  --answers answers-b.json --metrics metrics-b.json --output b.json
node scripts/workflow-eval.mjs compare --left a.json --right b.json --output comparison.json
```

Keep reports even when a decision fails. Comparison requires matching packet IDs, matching grading rules and complete agent answers.
It rejects fixture reports and single-case probes. Grade the full set for comparison. The host must verify the model labels and measurement sources.

- `correct` counts cases that passed every rule.
- `missed_checks` counts missing required actions, dependencies and groups of alternatives. Each missing group counts once.
- `unnecessary_questions` counts questions above the limit for the chosen actions.
- A case-level total needs measurements for every selected case. Zero and unavailable have different meanings.

## Measure skill size

Run both commands from the project root. Each report gives the byte count for each skill, the total and the startup skill.

```sh
node scripts/workflow-eval.mjs size --source v0.57.0 --output baseline-size.json
node scripts/workflow-eval.mjs size --source worktree --output revised-size.json
```

The count includes only `skills/*/SKILL.md`. The startup skill (`bootstrap_bytes`) is what Cursor and OpenCode inject; Claude Code and Codex inject the shorter `skills/using-razorback/references/session-start.md`, which this report does not count. Local line endings can affect it. Compare two commits to exclude checkout differences.
Use measured input tokens to check runtime savings. Read failed cases before accepting a smaller skill.

## Grade collected decisions

Grade each answer file against the packet that agent received:

```sh
node scripts/workflow-eval.mjs grade \
  --packets /tmp/razorback-workflow-baseline-packets.json \
  --answers /tmp/razorback-workflow-baseline-answers.json \
  --output /tmp/razorback-workflow-baseline-report.json

node scripts/workflow-eval.mjs grade \
  --packets /tmp/razorback-workflow-revised-packets.json \
  --answers /tmp/razorback-workflow-revised-answers.json \
  --output /tmp/razorback-workflow-revised-report.json
```

Grading uses the checked-in trusted expectation manifest; packets and answer files cannot replace it. The report records that manifest's SHA-256 hash, gives failure reasons for every scenario, and exits 1 when any decision fails. Invalid CLI arguments, malformed JSON, tampered packets, or an incompatible case set exit 2.

The grader rejects missing, duplicate, or unknown cases; unknown, duplicate, disallowed, or forbidden actions; missing required choices; unsafe terminal states or question counts; required actions in the wrong order; and answers whose `packet_id` does not match the supplied source packet. Scenario expectations may require an exact question count or a small allowed range when both choices are safe.

## Interpret evidence

`npm run test:workflow-eval` tests packet preparation and deterministic grading without network or model access. Its checked-in valid decisions use `evidence_kind: deterministic-fixture`. A green test proves the evaluator recognizes declared decisions; it is not evidence that an agent made those decisions.

Only answers collected from a real fresh-agent run use `evidence_kind: agent-run`. Compare their per-case reports directly. Treat latency and token usage as unavailable unless the harness produced those measurements for the same run.
