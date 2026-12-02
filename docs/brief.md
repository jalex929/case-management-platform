# Product brief (condensed)

Condensed from Jay's "Product Requirements & Engineering Implementation Brief", v1.0 (2026-12-02). It keeps every requirement but drops repetition. If this file and a later decision in `DECISIONS.md` disagree, `DECISIONS.md` wins.

## Mission

Build a functional, portfolio-quality healthcare case management workspace in Angular. It should show:

- enterprise frontend engineering
- a reusable design system
- REST integration
- accessibility built in from the start
- tests
- responsible AI-assisted development

The data is 100% synthetic. The app is not an electronic health record (EHR), not clinical decision support and not a production system. Never describe it as HIPAA-compliant or clinically validated.

**Product goal:** reduce the admin work of coordinating care, and make important information and next steps easy to find.

**Users:**

- **Case Manager:** the MVP, built in full.
- **Supervisor:** P1, a simplified view.
- **Administrator:** future.

A role switcher simulates sign-in, and the app says clearly that it is simulated. Hiding controls in the frontend is not authorization: the API must enforce permissions.

**Principles:**

- action-oriented
- context-preserving
- predictable
- accessible
- traceable (who changed what, and when)
- maintainable (shared components)
- human-directed: the software highlights; people decide

## Primary journey (the acceptance test)

1. Sign in and land on the dashboard.
2. Find a member needing follow-up.
3. Open the member's record.
4. Review the latest assessment and care plan.
5. Document a contact attempt.
6. Schedule a follow-up task.
7. Return to the queue.

Changes persist across navigation and refresh. The whole journey works with the keyboard alone, with status announcements and no data loss.

## Priorities

**P0 (MVP):**

1. App shell and navigation
2. Dashboard
3. Searchable, filterable case queue
4. Member workspace
5. Assessments
6. Care plans and interventions
7. Notes and activity timeline
8. Tasks
9. REST API
10. Persistent synthetic data
11. Design system
12. Tests and accessibility checks
13. CI and documentation

**P1:**

- supervisor dashboard
- assignment and reassignment
- saved filters
- draft autosave and unsaved-change guard
- audit history viewer
- workload analytics
- expanded responsive layouts
- a demo inspired by FHIR (the healthcare data-exchange standard)

**P2:**

- configurable assessment templates
- dashboards personalized by role
- assignment rules
- mock external integration
- exportable summaries
- keyboard shortcuts
- optional AI note organization with human review

Never trade P0 completeness for P1/P2.

## Routes

- `/dashboard`
- `/cases`
- `/cases/:caseId/{overview,assessments,care-plans,interventions,notes,tasks}`
- `/tasks`
- `/team` (P1)
- `/settings`: demo preferences, accessibility preferences, about this demo

Every route can be bookmarked and refreshed.

## Screens

### Dashboard

**Metrics:**

- active assigned cases
- cases needing attention
- overdue tasks
- upcoming follow-ups

All metrics are derived from the records. Clicking a metric opens the matching filtered view.

**Priority work:** overdue follow-up, assessment awaiting completion, care plan review approaching, documentation needing completion. These come from explicit demo rules, not risk prediction.

**Recent activity:** each event shows member/case, type, timestamp, actor and a link to the record.

**Upcoming tasks.**

**States:** loading keeps the layout stable, empty states explain why nothing appears, error states offer recovery, and urgency is never shown by color alone.

### Case queue

**Columns:**

- member name/ID
- case ID
- assignee
- status
- operational priority
- last activity
- next follow-up
- open task count

**Interactions:**

- search by name or ID
- filter by status, priority, assignee and overdue work
- sort by due date, recent activity or name
- open a case from its row
- reset filters
- show the match count
- server-side pagination

Filters live in URL query parameters. Seed at least 150 cases. Rows have visible focus, table semantics, one primary open action, and an optional restrained secondary menu.

### Member workspace

**Persistent header:**

- synthetic name
- member ID
- case status
- assignee
- last updated
- operational indicators
- a return path to the queue

**Sections:**

- **Overview:** summaries that each link to their section
- Assessments
- Care Plans
- Interventions
- Notes & Activity
- Tasks

**Layout:** desktop-first with app navigation, member header, section navigation, a main region and contextual actions. Secondary navigation collapses on small screens.

### Assessments

The questions are fictional and not validated:

- support needs
- transportation
- appointment coordination
- communication preferences
- daily living
- follow-up

**Features:**

- start a new assessment
- resume a draft
- move between sections
- save a draft
- validate
- show section completion
- review before submitting
- submit
- view past assessments

**Forms:** reactive forms with text, radio, checkbox, select, date and textarea fields, conditional questions, inline errors and section error summaries. Validation runs at sensible moments.

**State:** Draft → In Progress → Ready for Review → Submitted. Only valid transitions are allowed. A submitted assessment is read-only; a correction creates an amendment or new version.

### Care plans

A care plan has:

- ID
- case
- status
- created date
- review date
- goals
- interventions
- responsible parties
- progress updates

A goal has a title, description, target date, status and linked interventions.

An intervention has a type, description, owner, status, created date, due date (optional) and completion info.

**Actions:**

- create a plan
- add a goal
- edit a draft goal
- add an intervention
- update intervention status
- record progress
- complete a goal
- view plan history

**Goal, intervention and task are separate concepts in the data model.**

### Notes and activity

**Note types:**

- phone contact
- appointment coordination
- general update
- follow-up attempt
- administrative

**Fields:** case, type, subject, body, author, created date and status.

**Behavior:**

- draft, save and submit
- chronological order
- filter by type
- submitted notes can't be changed; amendments are shown separately

The activity timeline is derived from persisted events, not fabricated separately.

### Tasks

**Fields:**

- ID
- title
- description
- case
- assignee
- due date
- priority
- status
- created
- completed

**Status:** Open, In Progress, Completed or Cancelled. "Overdue" is computed, never stored.

**Actions:**

- create
- edit
- assign
- change due date
- complete
- filter by status
- sort by due date
- go to the case

Changes show immediately on the dashboard and in the queue.

## Design system

Angular Material is the base, customized.

**Semantic tokens:**

- color
- type scale
- spacing
- radii
- elevation
- focus
- status semantics
- breakpoints
- density
- motion

**Shared components:**

- app shell
- page header
- member context header
- status badge
- priority indicator
- table wrapper
- filter toolbar
- search input
- metric card
- empty state
- error state
- loading skeleton
- confirmation dialog
- form field wrapper
- validation summary
- timeline item
- task card
- section header

Each component documents its purpose, inputs/outputs, states, accessibility behavior, usage and constraints. A component showcase (or Storybook) is P1. Only extract a component when it shares real behavior.

## Angular architecture

- current stable Angular plus a matching Angular Material version
- standalone components
- strict TypeScript
- lazy-loaded routes
- dependency injection (DI)
- reactive forms
- signals for UI state
- RxJS for HTTP and async work
- `HttpClient`
- route guards
- centralized error handling
- OnPush change detection

No NgRx unless it's justified.

**Rules:**

- UI components never call HTTP directly; data-access services own the API calls.
- API contracts are typed.
- Business rules can be tested on their own.
- Each piece of UI state and server state has one clear owner.
- No duplicated derived state.
- Composition over inheritance.

## API

TypeScript REST API using SQLite, seed scripts and an OpenAPI contract (Fastify suggested). Endpoints are as listed in `docs/api/openapi.yaml`. Collections support pagination, filtering and sorting. Errors have one consistent shape.

**The frontend must handle:**

- offline
- timeout
- validation errors
- not found
- 401/403
- conflicts
- 500 errors

Messages to users are friendly and never show stack traces.

## Data

**Entities:**

- User
- Member
- Case
- Assessment
- AssessmentResponse
- CarePlan
- CareGoal
- Intervention
- CaseNote
- NoteAmendment
- Task
- ActivityEvent

Stable IDs. ISO 8601 times with one timezone policy, and date-only values kept separate from timestamps. Records carry a `version` field for concurrency.

**Seed:**

- several fictional case managers
- 150+ cases
- mixed statuses
- assessments in every state
- active and historical plans
- several interventions per plan
- past and future tasks
- realistic history
- empty states and edge cases

Names and IDs are obviously fictional.

## Accessibility

The target is WCAG 2.2 AA. Never claim conformance from automated results alone.

**Keyboard:** everything operable, visible focus, logical focus order, dialogs that trap and return focus, no keyboard traps.

**Forms:** every field labeled, required fields marked, errors associated with their fields, error summaries that link to the fields, conditional fields announced.

**Navigation:** landmarks, a skip link, a correct heading hierarchy, route changes announced, the current location marked.

**Tables:** header associations, understandable sort state, accessible pagination, row actions with real names.

**Visual:** contrast checked, nothing shown by color alone, zoom and text resize work, reduced motion respected, narrow screens work.

**Testing:** axe plus manual keyboard, screen reader, zoom and contrast checks. Known limitations are documented.

## Performance

- server-side pagination
- debounced search
- lazy routes
- stable row rendering (`track`)
- no redundant calls
- no avoidable layout shift

No virtual scrolling unless testing shows a need.

**Measure and record:**

- initial load
- route transitions
- filtering speed
- large lists
- form responsiveness
- bundle size

## Security and privacy

- no real protected health information (PHI)
- no secrets in git
- configuration from environment variables
- validation on the backend
- safe error messages
- no unsafe HTML
- a content security policy (CSP) when deployed
- dependency scanning
- record contents never logged
- demo sign-in labeled as a demo

Production use would need separate security, privacy, legal and infrastructure reviews.

## Testing

**Unit tests:**

- status transitions
- overdue calculation
- dashboard aggregation
- validation
- transforms
- filter and sort helpers
- permission display logic

**Component tests:**

- table states
- filter toolbar
- form errors
- dialogs
- navigation
- loading and empty states

**API integration tests:**

- valid and invalid requests
- missing records
- pagination
- filters
- conflicts
- persistence

**Playwright scenarios:**

1. Dashboard → case
2. Search and filter the queue
3. Submit an assessment
4. Care plan goal and intervention
5. Create and complete a task
6. Submit a note
7. Timeline updates
8. Refresh keeps the data
9. Validation blocks bad input
10. Full journey by keyboard

Plus axe scans on the major screens. Test data is deterministic and isolated.

## Git and CI

Small focused commits and pull requests (PRs). AI changes are reviewed before merging.

**CI runs:**

- install
- format check
- lint
- type check
- unit tests
- API tests
- build
- Playwright
- axe
- dependency audit

Required checks are documented, and a skipped check never counts as a pass.

## AI-assisted development rules

See `CLAUDE.md`.

## Phases

0. Discovery and architecture
1. Foundation: app, Material, tokens, shell, routing, shared components, API scaffold, schema, seed, CI
2. Queue and member workspace
3. Assessments
4. Care plans
5. Notes, activity and tasks
6. Quality: accessibility review, responsive, performance, coverage, docs, deploy
7. Portfolio: README, architecture, screenshots, video, design system docs, decisions, testing summary, limitations, case study

The first vertical slice: dashboard → queue → member → create a follow-up task → see it persist.

## Definition of done (MVP)

- The dashboard reflects persisted data.
- The queue searches, filters, sorts and paginates.
- Member routes work.
- Assessments save and submit.
- Care plans have goals and interventions.
- Notes can be created and submitted.
- Tasks can be created, updated and completed.
- Activity reflects changes.
- Data survives a refresh.
- Validation works.
- Loading, error and empty states exist.
- The keyboard journey works.
- Accessibility is tested automatically.
- Logic has unit tests.
- The API has tests.
- The E2E journey passes.
- The build passes.
- CI runs.
- Docs are current.
- No real PHI.
- Limitations are documented.

A screen that looks finished but has non-working buttons is not done.
