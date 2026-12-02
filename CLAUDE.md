# Working rules for agents

Read `docs/brief.md` (requirements), `docs/plan.md` (agreed plan) and `DECISIONS.md` before changing anything. `DECISIONS.md` wins over the brief when they disagree.

## Hard rules

- **Synthetic data only.** Never add real patient, member or clinical content, and never base the seed on real datasets. Use obviously fictional names and IDs.
- **Never claim** HIPAA compliance, clinical validation or WCAG conformance (aim for 2.2 AA and document known limitations).
- **No clinical judgment in code.** "Needs attention" and priority come from explicit, named operational rules, never from risk prediction.
- **Never say tests passed unless they ran and passed.** A skipped check is not a pass.
- UI components never call HTTP directly. Data-access services own the API calls.
- Goals, interventions and tasks stay separate in the data model. "Overdue" is computed, never stored.
- Submitted assessments and notes are never edited in place. Corrections are amendments or new versions.
- Every mutation writes its `ActivityEvent` in the same database transaction.
- Every PATCH checks `version` and returns 409 on mismatch.

## Before a feature

1. Read the relevant brief section.
2. Inspect existing code.
3. List the affected files.
4. Propose a short plan with acceptance criteria and tests.
5. Raise any unresolved requirement instead of inventing a domain rule.

## While building

- Make small, reviewable changes.
- Reuse the shared components.
- Add no dependency without a stated reason.
- Write tests alongside the code.
- Keep accessibility in place:
  - labels
  - focus management
  - announcements
  - nothing shown by color alone

## After building

1. Run lint, type check, unit, API and relevant E2E tests, and the build.
2. Review accessibility.
3. Update the docs, the ADRs and `DECISIONS.md`.
4. Report what was done, what was not, and the remaining risks.

## Decisions log

Log every product or architecture call in `DECISIONS.md`, labeled with who made it:

- **Jay's**
- **proposed, approved**
- **build default**
