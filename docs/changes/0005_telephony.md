# 0005 Shared phone line tables

Release: R1.

**What.** Kit template `telephony.sql.tmpl`: brand, call scripts, one thread per number, calls, messages, notes, consent per business and channel. The hub owns the line; this app holds no phone key.

**Source.** Kit template, unchanged.

**Tests.** `db/tests/03_internal_api.sql` (caller lookup), `12_notifications.sql` (consent).

**Guide.** `docs/guides/staff-portal.md`.
