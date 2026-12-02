# Phase 0 plan

Status: **proposed, awaiting Jay's review** (2026-12-02). This answers the brief's section 25. No application code is written until this plan is approved.

## 1. The product in one paragraph

Case Management Platform is the screen a case manager keeps open all day. It answers three questions: _what needs me now_, _what is going on with this member_, and _what did I just do and what happens next_. Each primary journey step must be recorded and persist across a refresh, without leaving the keyboard:

1. Dashboard (what needs attention)
2. Queue (find the member)
3. Member workspace (assessment and care plan context)
4. Note (document the contact attempt)
5. Task (schedule the follow-up)
6. Back to the queue, which now shows the new state

Everything else in the MVP deepens one of those steps.

## 2. Recommended architecture

One repo with npm workspaces:

| Part                  | Choice                                                                                              | Why                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Web app               | **Angular 22.3** (current stable) + **Angular Material 22.3**, zoneless, standalone, strict, OnPush | Current majors; zoneless is the default since v21                                                    |
| Language              | **TypeScript 6.0.x**                                                                                | Angular 22 requires `>=6.0 <6.1`. Do **not** take TS 7 yet                                           |
| Runtime               | **Node 24 LTS**                                                                                     | Angular 22 needs Node `^22.22.3 \|\| ^24.15.0`; this machine has 22.12.0 (see question 2)            |
| API                   | **Fastify 5** + TypeBox schemas + `@fastify/swagger`                                                | Schemas validate requests _and_ generate the OpenAPI doc, so the contract cannot drift from the code |
| Database              | **SQLite via `better-sqlite3`**                                                                     | Synchronous, transactional, fast, zero setup; one file per environment                               |
| Shared contracts      | `packages/contracts`: TypeBox schemas → TS types used by both API and Angular                       | One source of truth for the REST boundary                                                            |
| Unit/component tests  | **Vitest** (Angular's default runner since v21) + Angular Testing Library style                     | One runner across web, API and contracts                                                             |
| API integration tests | Vitest + `fastify.inject()` against a fresh in-memory DB per test                                   | No ports, deterministic                                                                              |
| E2E + accessibility   | **Playwright 1.65** + `@axe-core/playwright`                                                        | Brief requirement                                                                                    |
| State                 | Signals in feature-level store services; RxJS for HTTP; no NgRx                                     | Brief guidance; see ADR 0003                                                                         |

**Deliberate defaults the brief leaves open:**

- **A fixed demo clock.** The seed is generated relative to a "demo today". The API takes its clock by injection, so "overdue" and E2E tests are deterministic. The live demo uses the real date and reseeds relative to it.
- **Overdue is a pure function** in `packages/contracts` (`isOverdue(task, now)`). The API (for filters/counts) and the UI (for display) import the same function, and it is never stored.
- **Activity events are written in the same database transaction** as the change they describe. The timeline can never disagree with the data.
- **Optimistic concurrency:** every mutable record has `version`. A PATCH must send the version it read. A mismatch returns `409` with the current record, and the UI offers "reload and reapply".
- **Simulated sign-in:** the UI has a role/user switcher that sends an `X-Demo-User` header. The API checks the user's role on every write, so the permission check really exists on the server even though sign-in is fake. The UI labels it "Demo sign-in".
- **Dates:** timestamps are UTC ISO 8601 (`...Z`). Date-only fields (`dueDate`, `targetDate`, `reviewDate`) are `YYYY-MM-DD` strings, and the UI formats them in a single configured timezone (America/Chicago by default, shown in Settings).

## 3. Repository structure

```
case-management-platform/
  apps/
    web/                       Angular app (structure per brief §13)
      src/app/{core,shared,design-system,features/*}
      src/styles/{tokens,base,utilities}
    api/
      src/
        app.ts                 Fastify instance factory (used by server + tests)
        routes/                one file per resource
        db/                    schema.sql, migrations, repositories
        domain/                transition rules, permission checks
        seed/                  deterministic generator (seeded PRNG)
      test/
  packages/
    contracts/                 TypeBox schemas, generated TS types, shared pure rules
  e2e/                         Playwright specs + axe helpers
  docs/
    brief.md  plan.md  adr/  api/openapi.yaml (generated)  components/
  .github/workflows/ci.yml
  CLAUDE.md  DECISIONS.md  README.md
```

## 4. Domain model

```
User 1─* Case (assignedUser)          Member 1─* Case
Case 1─* Assessment 1─* AssessmentResponse
          Assessment 0..1─1 Assessment (amends)
Case 1─* CarePlan 1─* CareGoal 1─* Intervention
          CarePlan 1─* ProgressUpdate
Case 1─* CaseNote 1─* NoteAmendment
Case 1─* Task   (optional link: assessmentId | carePlanId | interventionId)
Case 1─* ActivityEvent (actor: User, subject: any entity type + id)
```

**Rules that hold the model together:**

- A **goal** is an outcome on a plan. An **intervention** is an action that serves a goal. A **task** is a dated work item for a person, and it may point at an intervention. Three tables, never merged.
- **Assessment states:** `draft → in_progress → ready_for_review → submitted`. Going back from `ready_for_review` to `in_progress` is allowed. Nothing leaves `submitted`. Corrections create a new assessment with `amendsId`.
- **Notes:** `draft → submitted`. Submitted notes cannot be changed, and amendments are separate rows.
- **Task status:** `open | in_progress | completed | cancelled`, set by people. `completedAt` is set if and only if status is `completed`.
- **Case "needs attention"** is a set of explicit, named demo rules (overdue task, stale draft assessment, plan review within 7 days, draft note older than 2 days). Each rule is a pure function with a label shown to the user. These are not clinical risk scores.

## 5. API contract

The first cut is in `docs/api/openapi.yaml`, covering the vertical slice in full. The rest of the endpoints from the brief are listed so the shape is visible. Once the API exists, that file is _generated_ from the TypeBox schemas, and this hand-written version becomes the reference the code is checked against.

## 6. Shared component inventory

Build them in this order. Each component is built when the first screen needs it, not all up front.

| Component                                              | First needed by     | Notes                                                                           |
| ------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------- |
| App shell (skip link, nav, landmarks, route announcer) | Slice 1             | Route changes move focus to the page `h1` and announce the title                |
| Page header                                            | Slice 1             |                                                                                 |
| Status badge                                           | Slice 1             | Text + icon + color; never color alone                                          |
| Priority indicator                                     | Slice 1             | Same rule                                                                       |
| Metric card                                            | Slice 1             | Is a link to the filtered view                                                  |
| Data table wrapper                                     | Slice 1             | `mat-table` + sort announcements + paginator labels + loading/empty/error slots |
| Filter toolbar + search input                          | Slice 1             | Synced to URL query parameters; debounced                                       |
| Empty / error / loading skeleton                       | Slice 1             | Error state has a Retry action                                                  |
| Member context header                                  | Slice 1             |                                                                                 |
| Section nav (member tabs)                              | Slice 1             | Route-driven tabs                                                               |
| Task card / task form dialog                           | Slice 1             | Dialog returns focus to its opener                                              |
| Form field wrapper + validation summary                | Slice 1 (task form) | Summary links focus each field                                                  |
| Confirmation dialog                                    | Slice 2             |                                                                                 |
| Timeline item                                          | Slice 2             |                                                                                 |
| Section header                                         | Slice 2             |                                                                                 |

Each component gets a short doc in `docs/components/` covering what the brief lists: purpose, inputs/outputs, states, accessibility behavior, usage and constraints.

## 7. Backlog with acceptance criteria

**Milestone 0, repo foundation (½ day)**

- Node 24 installed and workspaces scaffolded. Angular + Material run, the API runs, and `npm test` runs one test in each package.
- CI runs install, format check, lint, type check, unit, API tests and build. Playwright joins in Milestone 1.

**Milestone 1, vertical slice: "create a follow-up task and see it everywhere"**

- _API:_ schema, deterministic seed (6 users, 160 members/cases, tasks spread over −30…+30 days), and the endpoints `GET /dashboard/summary`, `GET /cases` (paging/filter/sort), `GET /cases/:id`, `GET /cases/:id/tasks`, `POST /tasks`, `PATCH /tasks/:id`, `GET /cases/:id/activity`, `GET /users`, `GET /me`.
- _Web:_ shell, dashboard (4 metrics + priority list + upcoming tasks), queue (search, 4 filters, 3 sorts, paging, URL state), member workspace (header + Overview + Tasks tabs), and the create/complete task dialog.
- **Accepted when** a Playwright test, using only the keyboard, does all of the following:
  - opens the dashboard and follows "Overdue tasks"
  - finds a seeded member by search and opens the case
  - creates a follow-up due tomorrow
  - sees the success announcement
  - returns to the queue and sees the "next follow-up" date updated
  - refreshes and still sees the task
  - sees the dashboard count changed
- axe reports no violations on dashboard, queue and member overview, and the API tests cover paging, filters, a 404, a 400 and a 409.

**Milestone 2, notes and activity:** note draft/submit/amend, a timeline built from events, and the full primary journey (the contact-attempt note) in E2E.

**Milestone 3, assessments:** the multi-section reactive form with conditional questions, draft save and resume, a review step, submit, a read-only view and amendments. Transition rules are unit tested.

**Milestone 4, care plans:** plan, goals, interventions, status changes, progress updates and plan history.

**Milestone 5, tasks page and quality pass:** the `/tasks` views, a manual screen reader/zoom/contrast review written up in `docs/accessibility.md`, performance baselines, and deployment.

**Milestone 6, portfolio:** README with screenshots, a case study and a short video. P1 items only after this.

## 8. Key decisions and tradeoffs

1. **Fastify + SQLite instead of a mock API (json-server or in-memory).** Costs a little setup, but the brief's backend items need a real API, including transactions, concurrency and validation.
2. **TypeBox contracts shared across API and web.** One small dependency for no hand-copied types and an accurate OpenAPI doc. The alternative, an OpenAPI-first generator, adds a build step and generated code to review.
3. **Signals stores per feature, no NgRx.** Simpler to read and enough for this scale. Revisit if cross-feature caching gets hard.
4. **Server-side filtering and paging from day one**, even at 160 rows. This shows the large-data approach the brief asks for, at the cost of slightly more API work.
5. **A demo clock injected into the API.** Overdue logic and E2E tests are deterministic, and the cost is one indirection.
6. **Zoneless Angular.** Current default, with less magic and a cleaner OnPush story. A few older Material/CDK patterns may need explicit signals.

These become ADRs 0001-0006 once Jay approves them.

## 9. Questions to resolve before building

1. **Working name: decided.** "Case Management Platform" (Jay, 2026-12-02). "CareFlow" was dropped because it is a real NHS EPR product by System C.
2. **Install Node 24 LTS on this machine?** Angular 22 refuses Node 22.12. Options: install Node 24 LTS (via winget), or install nvm-windows to keep both.
3. **GitHub visibility.** Public repos get free GitHub Actions minutes (you keep running out on private ones) and reviewers can read the code. Private until it's polished costs minutes on every push. Recommendation: private while scaffolding, then public before the first CI-heavy milestone.
4. **Timeline.** Is there an interview date? It decides whether Milestone 1 is the target or the full MVP.
5. **Where it lives online** (can wait until Milestone 5). Angular static hosting is easy; the Fastify + SQLite API needs a small server (e.g. Render or Fly.io). Or, for the demo only, a read-reset nightly instance.
