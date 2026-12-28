# Behavior tests and independent acceptance

Status: Complete. Tested source `1f320b3` on `feature/behavior-first-testing`, based on `main` at `c958956`. The implementation request and project policy authorize a task PR and merge after checks. No release or branch cleanup.

## What shipped

- Behavior-based test selection, independent authors for consequential rules, protected examples through fixes and focused fault checks for permissions, billing and data integrity.
- [Evaluation and replay](../docs/test-quality-evaluation.md). Revised solo tests caught 54 of 62 seeded faults and split authorship caught 52 using seven fewer examples. Prior solo tests caught 50. Keep ordinary work solo.
- The final pressure check covered urgency, disputed fixtures, overlapping controller tests, unavailable delegation, green refactoring and better inputs at the same case count. A fresh agent picked mixed-width numeric versions and a nonempty wishlist with an unrelated item.

## Verification

- 128 focused tests passed. The full local suite passed 720, failed zero and skipped four. Three need Windows or PowerShell. The optional external Goldfish integration needs explicit configuration.
- All six implementations passed the combined 152 examples each. Both protected handoffs matched their saved contents. The scorer does not call models in CI.
- The manifest audit, rule-copy check, diff check and staged Gitleaks scan passed. No dependency changes. No external reviewer selected or review campaign run.

## Scope and source control

The change covers the skills, prompts, synchronized rules, documentation, grading script and local trial fixtures. Only the original worktree was used. Each agent trial used a separate temporary directory. No outstanding task changes or unresolved findings. This run evaluated test selection on small examples. It did not profile a downstream CI installation.
