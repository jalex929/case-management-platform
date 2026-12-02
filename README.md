# Case Management Platform (demo)

A portfolio demonstration: an Angular workspace for healthcare case managers. It covers the case queue, member records, assessments, care plans, notes and follow-up tasks, backed by a real REST API.

> **All data is synthetic.** This is not an electronic health record, not clinical decision support and not a production system. It is not HIPAA-compliant and makes no such claim. The sign-in is simulated.

## Status

**Phase 0 (planning).** No application code yet.

- Requirements: [docs/brief.md](docs/brief.md)
- Proposed plan and open questions: [docs/plan.md](docs/plan.md)
- First API contract: [docs/api/openapi.yaml](docs/api/openapi.yaml)
- Decisions log: [DECISIONS.md](DECISIONS.md)

## Planned stack

| Layer | Stack |
|---|---|
| Web | Angular 22 + Angular Material 22, TypeScript 6.0 |
| API | Fastify 5 + SQLite |
| Contracts | Shared TypeBox contracts |
| Tests | Vitest, Playwright, axe-core |
| Runtime | Node 24 LTS |

Setup, testing and architecture sections will be added as each piece lands.
