# 0076: What's new marks for staff (Almash REQ-055)

Adds `app.staff_release_seen` (who has seen which release) and the door calls `staff_read:release_seen` and `staff_do:release_seen_mark`. The notes live in `src/features/whats-new/notes.ts`; the kit `whatsnew` module draws the pop-up in the staff menu bar. Ported from BuyBack 0074.
