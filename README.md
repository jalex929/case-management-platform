# Case Management Platform (demo)

A portfolio demonstration: an Angular workspace for healthcare case managers. It covers the case queue, member records, assessments, care plans, notes and follow-up tasks, backed by a real REST API.

> **All data is synthetic.** This is not an electronic health record, not clinical decision support and not a production system. It is not HIPAA-compliant and makes no such claim. The sign-in is simulated.

## Status

**Milestone 1 (vertical slice) built.** Dashboard, case queue, member workspace (overview, tasks, activity), My tasks, settings, and the follow-up flow, on a real API with simulated sign-in.

- Requirements: [docs/brief.md](docs/brief.md)
- Proposed plan and open questions: [docs/plan.md](docs/plan.md)
- First API contract: [docs/api/openapi.yaml](docs/api/openapi.yaml)
- Decisions log: [DECISIONS.md](DECISIONS.md)

## Planned stack

| Layer     | Stack                                            |
| --------- | ------------------------------------------------ |
| Web       | Angular 22 + Angular Material 22, TypeScript 6.0 |
| API       | Fastify 5 + SQLite                               |
| Contracts | Shared TypeBox contracts                         |
| Tests     | Vitest, Playwright, axe-core                     |
| Runtime   | Node 24 LTS                                      |

## Setup

Requires Node 24 (see `.node-version`).

```sh
npm install
npm run dev:api   # API on http://127.0.0.1:3000 (seeds an empty database on first run)
npm run dev:web   # Web on http://localhost:4200, proxies /api
```

## Checks

```sh
npm run lint && npm run typecheck && npm test   # contracts, API and web unit tests
npx playwright test                              # E2E + axe, own API on :3100 with a frozen clock
```

The E2E suite includes a keyboard-only run of the primary journey and axe-core WCAG A/AA scans on every main screen. Automated scans do not prove conformance; manual checks are still to do.
