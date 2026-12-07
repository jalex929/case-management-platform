# Case Management Platform

An Angular workspace for healthcare case managers, built end to end on a real API: the screen a case manager keeps open all day.

**Live demo:** [cases.jayfox.design](https://cases.jayfox.design) · **Case study:** [jayfox.design/case-management-platform](https://jayfox.design/case-management-platform)

> **Everything here is synthetic.** Every member, case and task is fictional. This is a portfolio demonstration, not an electronic health record, not clinical decision support and not a production system. It makes no HIPAA, clinical or WCAG conformance claim. Sign-in is simulated.

![Dashboard](docs/screenshots/01-dashboard.png)

## What it does

A case manager has three questions all day: _what needs me now_, _what's going on with this member_, and _what did I just do and what happens next_.

- **Dashboard:** active cases, cases that need attention, overdue tasks and upcoming follow-ups. "Needs attention" comes from named operational rules (such as "has an overdue task"), never from a risk score.
- **Case queue:** search by name or ID, filter by assignee, status, priority and overdue work, sort, and page. Everything runs on the server, and the filters live in the URL.
- **Member workspace:** summary, open tasks, the latest note and recent activity, with Overview, Tasks, Notes and Activity tabs. An on-hold case says why in its header.
- **AI summary of the notes, on request:** Claude writes three sentences and a next step from the submitted notes. It's labeled as AI-generated, never saved to the case, and capped on cost (cached, a few per visitor an hour, a small daily budget). The API key stays on the server.
- **Case notes:** five note types (phone contact, appointment coordination, general update, follow-up attempt, administrative). Save a draft that only you can see, finish it later, then submit. Submitted notes never change; a correction is added as an amendment under the note. Every case is seeded with its story: intake, the service being coordinated, contact attempts, and why it's on hold or closed.
- **Follow-up in a few keystrokes:** quick due dates, the assignee filled in, and an error summary that links to each field that needs fixing.
- **A department, not a list of users:** a director leads two teams (Community Support and Care Transitions), each with a supervisor, case managers and a caseload target. The Team page shows the reporting lines and who can do what.
- **A dashboard for each role:** a case manager sees their caseload and their team (who they report to, their teammates). A supervisor sees their team's workload by case manager against the target, plus unassigned cases. The director sees both teams side by side.
- **Roles enforced by the API:** a "View as" menu switches between case manager, supervisor, administrator and member, and the signed-in person's name, role and team show beside it. Case managers change their own cases, supervisors their team's, and the director views everything but changes nothing. A view-only screen explains why. A member sees only a plain-language page about their own case; every staff endpoint answers them 403.

| Supervisor: team workload                                             | Director: the department                                          | Team: reporting lines                 |
| --------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------- |
| ![Supervisor dashboard](docs/screenshots/10-supervisor-dashboard.png) | ![Director dashboard](docs/screenshots/11-director-dashboard.png) | ![Team](docs/screenshots/12-team.png) |

| Case queue                                        | Follow-up dialog                                              | View-only, explained                            |
| ------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------- |
| ![Case queue](docs/screenshots/02-case-queue.png) | ![Follow-up dialog](docs/screenshots/07-follow-up-dialog.png) | ![View-only](docs/screenshots/09-view-only.png) |

**The public demo is shared.** Every visitor works with the same synthetic data, which resets to a fresh copy every hour.

## How it's built

| Layer     | Stack                                                                           |
| --------- | ------------------------------------------------------------------------------- |
| Web       | Angular 22 (zoneless, signals, OnPush), Angular Material and CDK                |
| API       | Fastify 5, SQLite (better-sqlite3), OpenAPI generated from the schemas          |
| Contracts | One shared package: TypeBox schemas and pure business rules, used by both sides |
| Tests     | Vitest (unit and API), Playwright (end to end), axe-core                        |
| Runtime   | Node 24; one container on DigitalOcean App Platform                             |

```
apps/web            Angular app: core (API client, session), design-system, features, shared
apps/api            Fastify app: routes, repo (SQL), permissions, seed, demo reset
packages/contracts  Schemas + rules shared by web and API (contracts/web is the browser entry)
e2e                 Playwright journeys and accessibility scans
docs                Brief, plan, ADRs, API spec, design flows, screenshots
```

Rules the data can't break:

- **"Overdue" is calculated, never stored.** One rule in `contracts`, and "today" comes from the server's clock.
- **Every change writes its history in the same transaction**, so the activity timeline can't disagree with the data.
- **No silent overwrites.** Each change sends the version it read; a stale one gets `409` and an offer to reload.
- **Permissions live on the server.** Hiding a button isn't authorization.

The reasoning is in the decision records: [docs/adr](docs/adr/README.md), with every call logged in [DECISIONS.md](DECISIONS.md).

## Accessibility

Built in from the start, aiming at WCAG 2.2 AA:

- labels on every control
- focus moved to the heading on each page change
- saves announced to screen readers
- an error summary with links to the fields
- nothing shown by color alone

The end-to-end suite runs the main journey using only the keyboard, and axe-core scans every main screen.

Automated scans catch only part of the picture, so this is **not** a conformance claim. A manual screen reader, zoom and contrast review is planned.

## Tests

Run on 2026-12-03:

- 62 unit and API tests passing (contracts 12, API 32, web 18)
- 26 Playwright end-to-end tests passing, including the keyboard-only journey and the accessibility scans
- lint and type check clean

```sh
npm run lint && npm run typecheck && npm test   # unit and API tests
npm run e2e                                      # end to end + axe; starts its own API with a frozen clock
```

## Run it locally

Requires Node 24 (see `.node-version`).

```sh
npm install
npm run dev:api   # API on http://127.0.0.1:3000; seeds synthetic data on first run
npm run dev:web   # web on http://localhost:4200; proxies /api
npm run seed      # reset to a fresh seed
```

Production runs one container (see `Dockerfile` and `.do/app.yaml`). The API serves the built web app when `STATIC_DIR` is set, and resets the shared data every `DEMO_RESET_MINUTES`.

## How AI was used

I built this with Claude Code as a pair. I wrote the product brief and made the product and design decisions. The decisions log records who made each call:

- _Jay's_: mine
- _proposed, approved_: Claude proposed it, I approved it
- _build default_: Claude chose it, and I haven't reviewed it yet

No change is accepted on trust. Every change has to pass:

- lint
- the type check
- the unit and API tests
- the keyboard-only end-to-end run

The project's agent rules ([CLAUDE.md](CLAUDE.md)) also forbid:

- real patient data
- clinical judgment in code
- claiming a test passed when it didn't run

## Status and next

**Built:** the dashboard for each role, queue, member workspace, my tasks, the Team page, settings, the follow-up flow, and case notes with drafts and amendments, an AI summary of a case's notes, supervisor actions (assign an unassigned case and reassign a case from the team workload table), and a member view: "View as: Member" signs in as one synthetic member, who sees their own case in plain language, read-only. The API limits a member to their own summary (403 everywhere else).

Next:

1. Assign and reassign from the case page and the queue too (today only from the supervisor's dashboard).

Later: assessments, care plans, a tasks page, and the manual accessibility review. The full backlog is in [docs/plan.md](docs/plan.md).
