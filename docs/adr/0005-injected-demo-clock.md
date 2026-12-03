# ADR 0005: An injected clock

**Status:** Accepted (Proposed by Claude in docs/plan.md, approved by Jay 2026-12-02)

## Context

"Overdue" depends on today. Tests and screenshots that use the real clock change from day to day, and a visitor's laptop clock can be wrong.

## Decision

The API takes a `Clock`. Tests, E2E runs and screenshots freeze it with `FIXED_NOW`; production uses the system clock in the demo's time zone. The UI asks the API for today (`/api/context`) and never uses the browser clock for overdue.

## Consequences

- One indirection.
- Overdue logic and E2E results are the same on every run, and the UI always agrees with the server.
