# 0015 Internal API read models

Release: R1.

**What.** Functions behind `/internal/v1/*` for the hub: leads, lead, To-dos, alerts, activity, orders (jobs), staff, customer changes, customer lookup by phone, email or id, changes with counts, money days and summary, staff sync and revoke, session state, actions with idempotency.

**Source.** New for the hub contract (hub spec section 7).

**Tests.** `db/tests/03_internal_api.sql`.

**Guide.** `docs/guides/staff-portal.md`.
