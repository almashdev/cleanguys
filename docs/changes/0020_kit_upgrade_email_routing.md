# 0020 Kit 0.1.2 email routing

Release: R1.

**What.** Kit template `upgrade-email-routing.sql.tmpl`: the outbox takes the categories transactional, booking, payment, account, staff, owner, order and marketing; a marketing row can never be marked as sent by Amazon SES and always needs an unsubscribe link; mail queued to an address that may not get it is suppressed as it is queued; `app.email_may_send` and `app.email_suppress`.

**Source.** Kit template, unchanged.

**Tests.** `db/tests/12_notifications.sql`.

**Guide.** `docs/guides/admin.md`.
