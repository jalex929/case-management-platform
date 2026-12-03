# ADR 0001: A real API instead of a mock

**Status:** Accepted (Proposed by Claude in docs/plan.md, approved by Jay 2026-12-02)

## Context

The brief's backend items need transactions, concurrency checks, server-side validation and permissions. A mock (json-server or an in-memory fake) can't show any of those honestly.

## Decision

Build a small Fastify 5 API on SQLite (better-sqlite3), with a deterministic synthetic seed.

## Consequences

- A little more setup than a mock.
- Every rule a reviewer reads about (409 on stale edits, permissions, history written in the same transaction) is real and tested at the API level.
- Needs an always-on host for the public demo (see ADR 0007).
