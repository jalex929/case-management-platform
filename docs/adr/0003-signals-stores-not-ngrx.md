# ADR 0003: Signals stores per feature, no NgRx

**Status:** Accepted (Proposed by Claude in docs/plan.md, approved by Jay 2026-12-02)

## Context

The app needs shared state (the demo user, the server's today, per-feature data) but not app-wide event sourcing.

## Decision

Each feature keeps its state in signals inside an injectable store or page. A `dataVersion` signal tells open views to refetch after a change.

## Consequences

- Easy to read, with no action/reducer boilerplate.
- Enough for this scale. Revisit if cross-feature caching gets hard.
