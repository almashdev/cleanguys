# Back goes one page back in the app, and a sent request looks sent (almash REQ-135)

Found by doing every job of the app by hand. No migration.

- A page opened from a page took its place in the app, so Back skipped it. The worst case: a client who signed the agreement of a quote landed on Home, not on the quote with its deposit to pay.
- A client who sent a quote request from the account stayed at the bottom of an empty form, with the thanks out of sight above it. Now the answer stands alone, with See your request and Ask for another quote.
- A postal code like "99" was taken. The site and the app now ask for L1S 1A1, its first half, or nothing.
- The second Cancel the job button says Yes, cancel the job.
- No more "a.m.." at the end of a time.

Guide: none, no step changed. What's new: none, nothing changes for a person who is signed in to work.

Deck: none, only corrections of what the app already promised.

Test: `src/features/quote/quote.test.ts`, `apps/cleanguys-native/scripts/walk.mjs` (sign a quote and come back to pay). Undo: put the previous version back.
