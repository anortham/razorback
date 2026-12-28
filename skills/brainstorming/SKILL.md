---
name: brainstorming
description: Turns an unclear or consequential request into an approved design. Use when requirements are unclear, a change affects interfaces, stored data, security, or architecture, or asked to brainstorm or design.
---

# Brainstorming Ideas Into Designs

Turn an unclear or consequential idea into a design the user agrees with. Spend attention where a wrong guess is expensive, and nowhere else.

<HARD-GATE>
Do NOT write production code for a consequential design choice the user has not made or agreed to. Tell the user the choice and your recommendation, then wait for their answer. A choice the user's request already settles needs no second approval.
</HARD-GATE>

**Exception:** an empirical question (settled only by running code) takes `razorback:prototyping`: announce the question, get a one-line go-ahead, build the throwaway instrument, return with the verdict. The gate still bars production code.

## Triage First: How Much Process?

Judge by uncertainty, consequence, and coordination — not size:

- **Clear and low-consequence** (request says what to build; wrong details are cheap to fix): leave this skill and do the work. Small defects/tweaks → `razorback:fixing-small-issues`.
- **A list of small, independent items** (each clear and low-consequence): leave this skill. `razorback:fixing-small-issues` Batch mode runs one branch, one gate, one PR. An item count is not a reason for a plan.
- **Unclear** (two readings diverge): ask the question that separates them, then re-triage.
- **Consequential** (hard to reverse, or changes a public contract, stored data, security, or others' work): pick a path below.
- **Needs coordination** (spans sessions, agents, or people): architectural path.

A file or line count alone is not a risk assessment: a one-line auth change is consequential; a wide mechanical rename may not be.

## Three Paths

Start every path by reading touched code + `git log --oneline -10`. Before your first question, classify the request and say the classification out loud (e.g., "this looks bounded, so I'll present a short design here") so the user can override it:

### **Spike**
Feasibility question ("can we...", "is it possible...") whose output is an answer, not kept code (`razorback:prototyping`). No design doc or spec.
1. Explore enough context to frame the probe.
2. State question + probe plan in 2–3 sentences.
3. Investigate as cheaply as correctness allows.
4. Report findings as a recommendation; label anything built as throwaway.

### **Bounded**
Change to existing repo code with one or two consequential choices (new flag, small endpoint, changed default) where the flow is already here to read. No spec file, no implementation plan document.
1. Explore context (files, docs, commits).
2. Ask only clarifying questions that change the result, one at a time.
3. Present a short design in chat (approach, files touched, testing).
4. Wait for the user's answer on each consequential choice their request did not settle. If you must ask, ask in the same message the one publication question from `razorback:using-razorback` `references/publication-policy.md`.
5. On the default branch, create a branch first. For routine work, the current agent does the work directly (TDD applies). No plan file, worker, or task report. For consequential behavior, arrange independent acceptance first under `razorback:test-driven-development`. The lead can still implement the change. Delegate other independent parts via `razorback:dispatching-parallel-agents`. A part that hits a blocker (`razorback:using-razorback` `references/blocker-taxonomy.md`) is parked: finish the other parts, then report it as not done.
6. Review your own diff (Mode 1 checks of `razorback:requesting-code-review`: built what was asked, then quality), verify, commit, report; use `razorback:finishing-a-development-branch` (Plain finish: no morning report) when ready to integrate.

### **Architectural**
New projects, subsystems, or changes restructuring components/shared interfaces.
1. Offer visual companion if visual questions are likely (own message; see below).
2. Ask clarifying questions, one per message ("Interviewing").
3. Propose 2-3 approaches with trade-offs; lead with your recommendation.
4. Run `razorback:architecture-quality` for non-trivial work and capture the approved module/interface shape before presenting the design (or note `No Architecture Impact`).
5. Draft design sections (architecture, components, data flow, error handling, testing). Do not ask for approval section by section: the written spec is the one design approval. Ask unsettled consequential choices before drafting depends on them.
6. Proceed to "After the Design".

**New tool idea only:** write these three lines before any code, a spike included. Without data for the first line, get the data first. When the pass mark is not met on the stop date, stop.
- Largest possible saving: <time or cost, measured from existing logs or data>
- Pass mark: <the measured result that makes the tool worth keeping>
- Stop date: <date>

**Re-classify on new evidence:** hidden complexity discovered mid-task upgrades the path (stop, say so, step up). A task that turns out simpler than it looked, once you understand it, takes the lighter path (say so, continue).

**Terminal states:** Architectural → `razorback:writing-plans` when the work crosses a plan boundary (handoff, several sessions, or parallel workers) or the user chose a pre-merge reviewer, because only a plan run calls the reviewer; otherwise implement directly from the approved spec and finish as in Bounded. Bounded → execution. Spike → recommendation. Triage/downgrade → direct work.

**Anti-patterns:** **Ceremony for clear work** (skip design rounds when the request settles choices) and **Silent consequential choices.** (name hard-to-reverse or shared-contract choices before coding, however small the diff).

## Interviewing

- Infer and record routine, reversible details instead of asking. Ask only unresolved questions changing product intent, safety, scope, or architecture; otherwise state your call as a correctable proposal and proceed.
- Process steps (file locations, write-ups, formatting) are your calls — do them and report.
- Sketch named options with trade-offs and your pick; ask open questions only when intent is unknown.
- One question per message with a labelled, falsifiable guess ("I'm guessing X because Y — right?"). Prefer multiple choice.
- Get repo/tool/config facts from search and reads, never the user.
- Ask frontier questions with settled prerequisites; route code-answerable loops to `razorback:prototyping`.
- Stop once no frontier question changes product intent, safety, scope, or architecture, purpose/constraints/success criteria are clear, and your last material question drew no correction. Record defaults and proceed.

## After the Design

1. **Write design** to `docs/plans/YYYY-MM-DD-<topic>-design.md` (do not commit yet).
2. **Spec self-review:** fix placeholders (TBD/TODO), inconsistency, scope creep, and ambiguity inline (or dispatch `spec-document-reviewer-prompt.md` if subagents exist).
3. **Doubt pass (conditional):** if `razorback:architecture-quality` rated risk medium/high, try to refute the design here: for each key decision, name the strongest way it fails, check that against current source, and fold surviving objections into the spec (lead work, not a user gate). Do not send the design to another provider on your own. Run `razorback:cross-model-convergence` Doubt Pass only when the user or the project instructions asked for a second model; an allowed-provider list permits a call, it does not ask for one.
4. **User Review Gate:** User reviews written spec — the one approval for design and run. Summarize briefly, then ask:
   > "Spec written to `<path>`. Please review it and reply **approved** or tell me what to change. In the same reply, say yes or no: may I push the branch and open the PR when the run is done? May I also merge it when the checks are green, and then remove the branch and worktree? Name a pre-merge reviewer if you want one (codex or claude; none is the default)."

   Read `## Publication policy` in the project or global instructions first (`razorback:using-razorback` `references/publication-policy.md`): leave out of the question what it already answers.

   When the base branch is not on the remote, add that the PR needs it pushed too, and ask for that in the same question.

   Record reviewer choice and push/PR answer in the spec (`razorback:writing-plans` reads them). Visual digest (`<design-doc>.html`, `razorback:using-razorback` `references/digest-kit.md`) is opt-in: write only when requested in session or project instructions, adding "with a visual digest at `<design-doc>.html`". Revise and re-check on change requests. Only proceed once the user approves.
5. **Isolated workspace:** REQUIRED SUB-SKILL `razorback:using-git-worktrees` (skip only with explicit consent for small same-session work). Move the design doc into the worktree and commit it as the branch's first commit.
6. **Exit:** in the worktree, invoke `razorback:writing-plans` when the work crosses a plan boundary (see Terminal states); otherwise implement directly.

## Visual Companion

Browser tool for mockups/diagrams (not a mode). Offer once if visual questions are likely:

> "Some of what we're working on might be easier to explain if I can show it to you in a web browser. I can put together mockups, diagrams, comparisons, and other visuals as we go. It can be token-intensive. Want to try it? (Requires opening a local URL)"

**This offer MUST be its own message** with no other content. Wait for the user's response before continuing. Declined → text only. Accepted → read `visual-companion.md` and use browser only where seeing beats reading.

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "It's small, so no design choice is involved" | Size is not risk. A small change to a contract, data, or security gets its choice named first. |
| "I'll call it bounded and skip the spec" | Bounded means the flow already exists here to read. A new subsystem is architectural. |
| "The list has eleven items, so it is architectural" | Count the open choices, not the items. A list of clear items is a batch (razorback:fixing-small-issues); a plan file needs a handoff, a multi-session effort, or coordination. |
| "I understand this kind of app, so it's bounded" | Bounded measures the repo, not your familiarity. A new project has no existing flow — it is architectural. |
| "The user told me what to build, so every choice is settled" | The request settles the choices it names. An open consequential choice still goes to the user. |
| "The user told me exactly what to build, but I'll present a design anyway" | A choice the request settles needs no second approval. Proceed. |
| "I'll just scaffold while we talk" | Scaffolding for an open consequential choice is implementation. The gate bars it until the user answers. |
| "The spike works, so I'll keep the code" | A spike's output is an answer. Keeping the code is a new request — classify it. |
| "It grew, but I'm almost done — no need to re-classify" | Hidden complexity upgrades the path mid-task. Stop and say so. |
| "I classified it architectural, so I must finish the full process" | Once the task is understood and simpler than it looked, take the lighter path and say so. |
| "A quick prototype will settle this" | Only through the razorback:prototyping off-ramp, with a one-line go-ahead. Throwaway instrument, never production code. |

## Red Flags — STOP

- Presenting an open choice and starting in the same breath ("While you review that, I'll get started on...")
- Invoking `writing-plans` or an implementer before spec approval on the architectural path
- Committing a design doc on the current branch instead of the task worktree

## It's working if

- Clear work went straight to code; ambiguous work got one separating question; unsettled consequential choices waited.
- Architectural work got one approval carrying reviewer choice and push/PR answer; specs landed in the worktree; bounded designs stayed in chat.
