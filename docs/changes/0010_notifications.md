# 0010 Notification catalogue and outbox

Release: R1.

**What.** Catalogue of the 11 R1 emails; outbox rows carry a template code and variables (the web app renders them in the CleanGuys theme); `app.notify` (suppression, one message per moment, repeat window, marketing waits for the mailing address and carries one-click unsubscribe), `app.notify_staff` (email and bell alert per role, Admins when a role is unstaffed), claim and result functions for the tick, unsubscribe by token with consent withdrawn for CleanGuys only.

**Source.** From CarmaCars `0018_notifications`, `0023_notification_wiring`, `0270_no_double_texts`, `0900_r35v_fewer_repeats`, `0034`/`0035`. Codes renamed: renter to client, booking request to quote request.

**Tests.** `db/tests/12_notifications.sql`.

**Guide.** `docs/guides/staff-portal.md`.
