# ADR 0002: Shared typed contracts

**Status:** Accepted (Proposed by Claude in docs/plan.md, approved by Jay 2026-12-02)

## Context

The web app and the API must agree on every request and response, and on business rules such as when a task is overdue. Hand-copied types drift.

## Decision

One `contracts` package holds TypeBox schemas and pure rule functions. The API validates requests with the schemas and generates its OpenAPI document from them; the web app imports the types and rules through a browser entry (`contracts/web`) that leaves TypeBox out of the bundle.

## Consequences

- One small dependency, no code generation step.
- The screens, the server and the API docs can't disagree.
- Rules are pure functions with no clock or I/O, so they're unit tested once and trusted on both sides.
