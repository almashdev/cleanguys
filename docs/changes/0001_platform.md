# 0001 Platform tables

Release: R1.

**What.** Kit template `platform.sql.tmpl`: schema marker, staff, revoked sessions, single-use sign-in tokens, break-glass admin row, append-only audit log, email outbox and suppression, rate limits, live topics.

**Source.** Kit template, unchanged.

**Tests.** `db/tests/01_rls.sql`, `02_security.sql`.

**Guide.** `docs/guides/staff-portal.md`.
