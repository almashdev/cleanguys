# 0021 Email routing, CleanGuys side

Release: R1.

**What.** Account emails get the category "account". A person who unsubscribed still gets transactional mail; only a bounce or a complaint stops everything (`app.notify` now asks `app.email_may_send`). The tick is handed the bounced and the unsubscribed lists apart. New setting `email_transactional_fallback` (off): whether Resend may carry client and staff mail while Amazon SES cannot send. Marketing goes through Resend only. The kit helpers stay internal: the service role still calls only `public.server` and `public.door`.

**Source.** New (kit 0.1.2 wiring). Functions changed with `pg_temp.patch_fn`.

**Tests.** `db/tests/12_notifications.sql`, `src/emails/templates.test.ts` (every template declares the category the database uses).

**Guide.** `docs/guides/admin.md`.
