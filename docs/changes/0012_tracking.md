# 0012 First-party tracking

Release: R1.

**What.** Visitor sessions, signal rules (service rules, as rows), `app.track_ingest` (rate limited, page views only without analytics consent, query strings never stored), score and level, one bell alert when a visitor turns hot, heartbeat, live and history lists, retention purge.

**Source.** From CarmaCars `0060`, `0086`, `0103`, `0118`/`0121`, `0814`. Rules rewritten for services.

**Tests.** `db/tests/13_tracking.sql`.

**Guide.** `docs/guides/staff-portal.md`.
