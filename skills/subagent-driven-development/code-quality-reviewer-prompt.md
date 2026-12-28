# Code Quality Reviewer Prompt Template

The lead applies this checklist directly during inline review, after spec compliance passes. Standalone (Mode 2) reviews use the dispatch table in `requesting-code-review/SKILL.md`.

**Purpose:** the implementation is clean, tested, maintainable.

Read the modified symbols and search for their callers.

**Test quality:**
- Which distinct bug does each new example catch? Check for repeated cases across layers and expensive setup.
- Check protected tests, fixtures and helpers against the handoff. Verify any correction against the contract.
- For changed permissions, billing and data integrity, require an actual fault (planted, or the original bug), a focused assertion failure and a clean pass per rule. For routine changes, name a realistic mistake and the test that catches it.
- Look at each changed or deleted test, threshold, and skip marker: was a check weakened to get a pass? That is a Critical finding.

<!-- Canonical security checklist: skills/security-review/SKILL.md — update all copies together. -->
**Security:**
- No secrets, credentials, tokens, or connection strings in the diff?
- Input validated at trust boundaries (injection, path traversal, unsafe deserialization)?
- Authorization checked on new or changed routes/APIs?
- New dependencies vetted (source, maintenance, known CVEs)?
- No sensitive data written to logs or error messages?

**Returns:** Findings (Critical/Important/Minor), optional Open Questions / Assumptions, Assessment
