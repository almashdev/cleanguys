# 0054 Webhook retry

Migration `db/migrations/0054_webhook_retry.sql`, DB test `db/tests/29_webhook_retry.sql`, code test `src/server/security-lows.test.ts`. Security audit finding 14 (`docs/security/audit-2026-11.md`). New, not in the reference inventory.

**What.** `app.payment_event` gains `claimed_at`, `done_at` and `attempts`; events seen before are marked done. `public.server` gains `kit_payment_event_claim` (answers `apply`, `done` or `busy`), `kit_payment_event_done` and `kit_payment_event_release`. The Stripe webhook claims, applies, then marks done; on a failure it releases and answers 500 so Stripe retries; a copy arriving mid-apply gets 409. `kit_payment_event_once` stays for compatibility and records the event as done.

Same release, code only: the app's sign-out ends the session at the sign-in service (finding 16), the app API limiter moved to the shared database limiter (finding 13), and the vendored kit requires `iss` on access tokens (finding 12).
