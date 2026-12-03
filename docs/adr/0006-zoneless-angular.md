# ADR 0006: Zoneless Angular

**Status:** Accepted (Proposed by Claude in docs/plan.md, approved by Jay 2026-12-02)

## Context

Angular 22 defaults to zoneless change detection, driven by signals.

## Decision

Run zoneless with OnPush components and signals throughout.

## Consequences

- Less hidden change detection, and a cleaner story for performance.
- A few older Material/CDK patterns may need explicit signals.
