# ADR 0004: Server-side filtering, sorting and paging from day one

**Status:** Accepted (Proposed by Claude in docs/plan.md, approved by Jay 2026-12-02)

## Context

There are only 160 cases, so client-side filtering would work today. Real caseloads are larger, and the brief asks for the large-data approach.

## Decision

The case queue sends search, filters, sort and page to the API, which does the work in SQL. Filters live in the URL, so a refresh or a shared link restores the view.

## Consequences

- Slightly more API work.
- Shows the approach that scales, and makes the queue's state shareable and testable.
