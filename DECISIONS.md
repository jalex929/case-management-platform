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
- **build default:** The job-positioning notes and deck YAML from the brief are kept out of this repo, because the repo may become public. They belong in deck-builder.

## 2026-12-02: Milestone 1 build

- **build default**: Node 24 runs from a user-level zip in `~/tools` because the system installer needed an admin prompt nobody was present to approve.
- **build default**: npm 11 `allowScripts` approves only better-sqlite3 and esbuild.
- **build default**: `contracts/web` is a browser entry with types, rules and labels only, so TypeBox stays out of the web bundle.
- **build default**: `/api/context` gives the UI the server's today and time zone; the UI never uses the browser clock for "overdue".
- **build default**: permissions are enforced in the API: supervisor full, case manager only on assigned cases, administrator read-only.
- **build default**: E2E runs its own API on port 3100 with `FIXED_NOW` and a fresh database file so results are repeatable.
- **build default**: the member workspace keeps one h1 that changes from "Loading case" to the member name; focus waits for the real name before moving.
- **build default**: pressing Enter in the queue search goes through the same debounced stream as typing, so a stale search cannot fire after a case is opened.

