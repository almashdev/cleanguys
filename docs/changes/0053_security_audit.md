# 0053 Security audit

Migration `db/migrations/0053_security_audit.sql`, DB test `db/tests/28_security_audit.sql`, code test `src/lib/security-audit.test.ts`. The database part of the audit in `docs/security/audit-2026-11.md` (checklist `docs/almash-port/security-checklist-reel.md`). New, not in the reference inventory.

**What.** `app.ledger_parties` runs as its reader (`security_invoker`); the private bucket `cleanguys-private` is made private by the migration. In code: one email reader (`normEmail`), sign-ins count only with a confirmed email (`verifiedEmail`), the client address comes only from the front door's headers (`clientIpFrom`, Caddy snippet `cg_client_ip`), rate limits never fail open on the live site, the crew API routes go through `crewOf()`, and app passwords past 72 bytes are refused.
