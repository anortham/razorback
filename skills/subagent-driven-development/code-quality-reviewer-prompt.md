# Code Quality Reviewer Prompt Template

The lead applies this checklist directly during inline review, after spec compliance passes. Standalone (Mode 2) reviews use the dispatch table in `requesting-code-review/SKILL.md`.

**Purpose:** the implementation is clean, tested, maintainable.

Read the modified symbols and search for their callers.

**Test quality:**
- Run the mutation check: mentally mutate the production code; a test should fail for each realistic mutation.
- Look at each changed or deleted test, threshold, and skip marker: was a check weakened to get a pass? That is a Critical finding.

<!-- Canonical security checklist: skills/security-review/SKILL.md — update all copies together. -->
**Security:**
- No secrets, credentials, tokens, or connection strings in the diff?
- Input validated at trust boundaries (injection, path traversal, unsafe deserialization)?
- Authorization checked on new or changed routes/APIs?
- New dependencies vetted (source, maintenance, known CVEs)?
- No sensitive data written to logs or error messages?

**Returns:** Findings (Critical/Important/Minor), optional Open Questions / Assumptions, Assessment
