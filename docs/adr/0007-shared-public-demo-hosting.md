# ADR 0007: Shared public demo on one always-on service

**Status:** Accepted (Jay, 2026-12-02)

## Context

The demo has to be live, fast on the first visit, and reachable on jayfox.design. Free hosts that sleep make the first visit take 30 to 60 seconds. The portfolio itself runs on serverless functions, which can't keep this API and its database running.

## Decision

Run one container on DigitalOcean App Platform (about $5/month) at cases.jayfox.design. The API also serves the built Angular app (`STATIC_DIR`). Every visitor shares one synthetic data set that resets to a fresh seed every hour (`DEMO_RESET_MINUTES=60`), and the UI says so. Every response and the page itself ask search engines not to index the demo.

## Consequences

- No sleep, one deploy, same origin (no CORS).
- Visitors can see each other's changes for up to an hour. Private per-visitor sandboxes were considered and dropped.
- Container storage is temporary, which suits a demo that resets anyway.
