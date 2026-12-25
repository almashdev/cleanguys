# 0146: offer emails have their own switch (REQ-130)

- An empty mailing address was the only thing that held offer emails back. The address is now filled for receipts, email footers and dispute packs, so it can no longer be the switch.
- New setting **Send offer emails** (Settings, email), off. Birthday codes, prize reminders and seasonal reminders go out only when it is on, the mailing address is filled and the client agreed.
- Switched off again, emails that already wait are held.
- Bookings, receipts and account emails are not touched.

Migration: db/migrations/0146_marketing_switch.sql
Test: db/tests/12_notifications.sql. Rollback: none needed, the older site keeps working on this schema.
