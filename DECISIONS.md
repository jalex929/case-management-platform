# Decisions log

Each entry records the date, the decision and who made it:

- **Jay's**: Jay decided it.
- **proposed, approved**: Claude proposed it and Jay approved it.
- **build default**: Claude chose it and Jay has not reviewed it yet.

## 2026-12-02

- **Jay's:** Build the Angular case management demo from Jay's brief (`docs/brief.md`). Synthetic data only.
- **Jay's:** The working name is **Case Management Platform**. The brief's placeholder "CareFlow" was dropped because it is a real NHS EPR product by System C.
- **build default:** Wrote the Phase 0 plan (`docs/plan.md`) before any code, as section 25 of the brief asks. Section 9 of the plan lists the open questions.
- **build default:** Stack versions checked on npm (2026-12-02):
  - Angular and Material 22.3, which require TypeScript 6.0.x and Node `^22.22.3 || ^24.15.0`
  - Fastify 5.12
  - Playwright 1.65
- **build default:** Personal notes in the brief that aren't about the product are kept out of this repo, because the repo may become public.

## 2026-12-02: Milestone 1 build

- **build default**: Node 24 runs from a user-level zip in `~/tools` because the system installer needed an admin prompt nobody was present to approve.
- **build default**: npm 11 `allowScripts` approves only better-sqlite3 and esbuild.
- **build default**: `contracts/web` is a browser entry with types, rules and labels only, so TypeBox stays out of the web bundle.
- **build default**: `/api/context` gives the UI the server's today and time zone; the UI never uses the browser clock for "overdue".
- **build default**: permissions are enforced in the API: supervisor full, case manager only on assigned cases, administrator read-only.
- **build default**: E2E runs its own API on port 3100 with `FIXED_NOW` and a fresh database file so results are repeatable.
- **build default**: the member workspace keeps one h1 that changes from "Loading case" to the member name; focus waits for the real name before moving.
- **build default**: pressing Enter in the queue search goes through the same debounced stream as typing, so a stale search cannot fire after a case is opened.

## 2026-12-02: Direction and launch (session with Jay)

- **Jay's:** The project is an engineering demo: people should see Angular in action, the code and the write-up. It is not a product. It does not depend on the modular-programming repo.
- **Jay's:** Target: done tomorrow (2026-12-03), which means four things. A polished staff side on the live API, a live demo, a public repo with docs that justify the choices, and the case study live. All go public together.
- **Jay's:** Host on DigitalOcean App Platform (always on, about $5/month) at `cases.jayfox.design`. Not a free tier that sleeps, and not the FoxCS droplet (it holds student data). ADR 0007.
- **Jay's:** One shared data set for every visitor, reset every hour, with an on-screen note. Private per-visitor sandboxes are dropped.
- **proposed, approved:** The demo asks search engines not to index it (`X-Robots-Tag` on every response, robots meta in `index.html`). The case study is the page to find; synthetic member names stay out of search results.
- **proposed, approved:** ADRs 0001-0006 from `docs/plan.md` section 8 are accepted and written up in `docs/adr/`.
- **proposed, approved:** The README says how AI was used (built with Claude Code; Jay made the product and design decisions; every change verified by tests, lint, type check and the keyboard-only E2E run).
- **Jay's:** After the launch, in order: a "Viewing as" role switch in the header (once Jay knows his credits), a member view as a fourth role, then notes and activity. The member portal stays a concept until then. Not yet ordered: an AI activity summary (would need a hard spending cap) and milestones 3 to 5.
- **build default:** The API serves the built web app when `STATIC_DIR` is set (`@fastify/static`, added for one service on one origin). The Dockerfile runs it; `.do/app.yaml` describes the App Platform service. Docker isn't installed on Jay's machine, so the image is first tested by DigitalOcean's build.
- **build default:** The reset deletes and reseeds inside one transaction, so a request sees the old data or the new, never half. Ids restart with the fresh seed.

## 2026-12-03: Demo polish before launch

- **Jay's:** Fewer overdue tasks in the seed. Past-due tasks are mostly completed, so a case manager sees about 1 to 7 overdue, not 16.
- **Jay's:** The header menu picks a user type ("View as": case manager, supervisor, administrator), not a person. The signed-in person's initials, name and role show beside it, the way a real app shows a profile. Each role signs in as one demo person: Dana Alvarez, Pat Reyes, Jess Novak. This brings the post-launch "Viewing as" item forward.
- **build default:** Each role in the menu carries one line on what it can do. The view-only case is shown by Dana opening another case manager's case. A stored user who isn't one of the three falls back to Dana.
- **build default:** Reset filters sits beside the result count and shows only when there's something to reset. Pages never scroll sideways at 390px; an E2E test checks it.
- **build default:** Component style budget warning raised from 4 kB to 6 kB; the app shell holds the header, nav and profile styles. The error limit stays at 8 kB.

## 2026-12-03: The department behind the roles

- **Jay's:** Each role gets a meaningful view, and the hierarchy shows how the organization is set up. The director (administrator) gets a whole-department snapshot, a supervisor has a team to manage, and a case manager sees their cases plus who they report to.
- **build default:** The structure is a Care Management department: the director Jess Novak leads two teams. Community Support (supervisor Pat Reyes, 4 case managers, target 30 active cases each) serves members living at home. Care Transitions (supervisor Lee Hargrove, 3 case managers, target 25) serves members moving between care settings. Seed grows to 210 cases, split by team size, and about 1 in 20 active cases waits unassigned. Supervisors hold a few case reviews of their own.
- **build default:** Supervisors can change only their own team's cases (before this, any case). Tasks can only be assigned to someone on the case's team. The API enforces both.
- **build default:** One dashboard endpoint, scoped by role (`mine`, `team`, `organization`) with the same metrics, so the numbers roll up. The supervisor and director views swap "Upcoming follow-ups" for "Unassigned cases". A workload table shows active cases against the caseload target, with a worded "Over target" flag, not color alone.
- **build default:** New Team page (everyone can see it): where you fit, the org chart as a nested list, and a "who can do what" table. Case pages show the owning team. The queue's default "Assigned to" follows the role: me, my team, or anyone.
- **build default:** Schema version 2. An older local database file is dropped and reseeded (synthetic data, so no migration).

## 2026-12-03: Launch on DigitalOcean

- **build default:** The Docker build stage installs Python, make and g++. DigitalOcean's first build failed because better-sqlite3 13.2.0 compiled from source on `node:24.22.3-slim` and node-gyp found no Python. The runtime stage is unchanged.
- **Jay's:** Auto-deploy on push to `main` is on, one $5/month shared container, no Function or database components.
- **Jay's:** The header's role menu, avatar and name stay in the same place for every role. The profile block has a fixed width (17.5rem, sized for "Case manager · Community Support"), and a longer line is cut with an ellipsis.
- **build default:** Timestamps add the year when it differs from the server's today, so a case last touched in December 2025 can't read as a date still to come.
- **Jay's:** A better favicon. **build default:** It matches the header mark, a navy rounded square with a white "CM", as SVG with ICO and Apple touch fallbacks, and `theme-color` set to the brand navy.
- **build default:** Only hashed bundles (`main-AB12cd34.js`) get the one-year immutable cache. Every other static file, favicons included, is revalidated, so a changed icon shows up after a deploy.

## 2026-12-03: Case notes

- **Jay's:** Cases need notes so the data feels real: why a case is on hold, what service is being coordinated, contact attempts. Built before the AI summary and before the case study goes out.
- **proposed, approved:** The on-hold reason shows in the case header, and the note that put the case on hold sits in its notes.
- **build default:** Notes follow the brief: five types, draft then submit, submitted notes never edited, corrections as amendments. Every note change writes its activity event in the same transaction (`note_drafted`, `note_draft_updated`, `note_submitted`, `note_amended`).
- **build default:** A draft is visible only to its author until submitted; the API returns 404 for someone else's draft. Writing notes follows the same rules as tasks (assigned case manager or the team's supervisor; the director can't).
- **build default:** Seeded notes use their own random stream, so every existing member, case, task and test fixture is unchanged. Each case gets an intake note, two or three notes from its service theme, sometimes a general one, and a hold or closing note that is always the latest. Wording is operational only: scheduling, contact and paperwork, never clinical. All organizations named in notes are fictional.
- **build default:** `cases.hold_reason` is stored on the case and returned only while the status is on hold. Schema version 3; older demo databases are dropped and reseeded.

## 2026-12-03: AI summary of a case's notes

- **Jay's:** Build the AI summary before the case study goes out. The key lives only in the DigitalOcean app's encrypted `ANTHROPIC_API_KEY` env var. Monthly spend may reach $10, but staying well under is the goal.
- **proposed, approved:** A $10 monthly spend limit in the Anthropic Console is the backstop behind the app's own caps.
- **build default:** On demand only (a "Summarize notes" button on the Overview), never on page load, because every new summary costs money. It is labeled "AI-generated. Check it against the notes before acting on it." and is never saved to the case: the notes stay the record. This is the brief's P2 "optional AI note organization with human review", kept to a read-only summary.
- **build default:** Only submitted notes go in (never drafts), plus the case status and hold reason, the 25 most recent at most. The prompt allows operational facts only, no clinical judgments, and tells the model the notes are data, not instructions.
- **build default:** Cost caps, in order: a cache keyed by the exact notes (seeded cases are the same after every reset, so each is paid for once per server start); 5 new summaries per visitor IP per hour; an estimated $0.25 per UTC day across everyone (about $7.50 a month at the very most), worked out from the token usage each response reports; `max_tokens` 1200 and low effort. Changeable with `AI_DAILY_BUDGET_USD`.
- **build default:** Model `claude-opus-5-5` (set with `AI_SUMMARY_MODEL`), about 1 to 2 cents a summary. `claude-haiku-5-5` would be roughly 40 times cheaper if the budget ever matters. Server-side refusal fallback is on. Provider errors become a safe message; the provider's own error text never reaches the browser.
- **build default:** Without an API key the endpoint answers 503 and the panel says summaries aren't set up. Tests and E2E never call the model.

## 2026-12-03: Seed data tells one consistent story per case

- **Jay's:** "Make sure the data makes sense." Every part of a case should agree with its notes.
- **build default:** Hold reasons come from the case's own story (the ride provider's vendor change on a transportation case, Riverside's next opening on a two-provider case), or from a personal reason that fits any case (out of state, a short hospital stay). Where a hold only makes sense partway through a story (the community center waitlist), the story stops before the later notes.
- **build default:** Each theme has one correction that fits its first note; amendments no longer pick a random correction.
- **build default:** Tasks come from a list for the case's theme, and no title repeats on one case. The task picker still uses one random draw per task, so members, cases and the E2E fixtures are unchanged.
- **build default:** When a note records a new contact preference ("texts after 2 PM"), the member's preferred contact is set to text. Generic notes say "the number on file", not "the preferred number", since some members prefer mail.

## 2026-12-07: Milestone 2 journey test

- **build default:** The contact-attempt journey E2E test (`e2e/notes.spec.ts`) uses only the keyboard: it opens the case from the queue, moves between case sections with the tab list's arrow keys, picks "Follow-up attempt" by typing in the open Type list, submits, checks the announcement and the activity timeline, then refreshes. Two helpers, `arrowTo` and `openSection`, live in `e2e/helpers.ts`.

## 2026-12-07: Supervisor assign and rebalance

- **build default:** A supervisor assigns an unassigned case, or moves an active case from one case manager to another, from their dashboard: an "Unassigned cases" list with an Assign button per case, and a "Reassign a case" button on each workload row. Both open one small dialog (case, then "Assign to", with each case manager's active count beside their name).
- **build default:** New `PATCH /api/cases/:id` with `{ version, assignedUserId }` only. Only the case's own team supervisor may call it; case managers and the director get 403, following the earlier rule that the director doesn't change case work. The assignee must be a case manager on the case's team (400 with a field error otherwise, including the supervisor themselves). A closed case can't be assigned. A stale `version` returns 409 with the current case. Unknown body fields are stripped, as for tasks.
- **build default:** The change writes `case_assigned` ("Case assigned to Chris Okafor") or `case_reassigned` ("Case reassigned from Dana Alvarez to Jamie Ferreira") in the same transaction. Picking the current assignee is a no-op: no new version, no event. Open tasks stay with whoever holds them; moving tasks is a separate decision for later.
- **build default:** Queue rows now carry the case `version`, so a supervisor can assign straight from a list without loading each case. No database change; schema version stays 3.
- **build default:** Success is announced through the live announcer ("…is now assigned to Chris Okafor. Dashboard updated.") and the dashboard refetches. Focus returns to the opening button; when an assigned case leaves the unassigned list, focus moves to the "Unassigned cases" heading instead of being lost.

## 2026-12-07: Member view

- **Jay's:** A member view as a fourth role in the header's "View as" menu, next in the post-launch order. The member sees their own case in plain language, read-only.
- **build default:** "Member" signs in as one seeded synthetic member, Owen Copperdale (`MBR-00071`): Dana Alvarez's in-progress case with a follow-up coming up. The seed is deterministic, so it is the same member after every reset. The header keeps the same fixed-width profile block; the role line reads "Member".
- **build default:** One page, `/my-case`, with four parts: what is happening now (status in plain words, and why it is paused if on hold), the next step (the next date the team plans to be in touch), the case manager, and how to reach the team. Contact details are fictional (555-01xx numbers, example.org addresses) and the page says so.
- **build default:** The member never sees notes, drafts, task titles, priority, the case summary or other members. The next step is a date and a generic line ("Dana plans to be in touch with you by this date."), not the internal task title. Staff hold reasons are reworded for the member in `apps/api/src/member-home.ts`; an unknown reason gets a neutral line, never the staff text.
- **build default:** The API enforces it. A member id in `X-Demo-User` signs in with the new `member` role, and members are on an allow-list (`GET /api/me`, `GET /api/member/home`): every other `/api/` route answers 403, so a new staff endpoint is closed to members by default. Staff get 403 on `/api/member/home`. `/api/users`, `/api/organization`, `/api/context` and `/api/health` stay open to anyone, as before (the app loads them before sign-in).
- **build default:** In the web app, a member's nav shows "My case" and "About" (the Settings page). Staff routes send a member to `/my-case`, and `/my-case` sends staff to their dashboard.
- **build default:** No schema change (still version 3). Members are not rows in `users`; the member role lives only in the contracts and the API.

## 2026-12-07: Assign dialog counts

- **build default:** The assign dialog's "(N active)" beside each case manager now comes from the dashboard's own workload rows, so it always matches the table. It used to count from one 100-row list request, which came up short on a team with more than 100 active cases (Chris Okafor showed 21 instead of 26). An E2E test checks every name against the workload.

## 2026-12-07: Favicon is the header's CM logo

- **Jay's:** The favicon is the same CM logo as the header's top-left corner: a white rounded square with navy "CM". The earlier favicon had the colors reversed. Briefly switched to the JF mark, then Jay chose the header logo instead.
- **build default:** The icon files are rendered from the live header logo itself (ICO at 16, 32 and 48 px, a 48 px PNG, and a 180 px Apple touch icon on white), so they can't drift from it.
