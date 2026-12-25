# 0145: the Lock Screen card follows the crew's sign-in (REQ-120)

- **Crew.** The minute tick kept sending the card to a phone whose sign-in had ended, for up to 90 days. The phone now keeps the hash of its sign-in. When that sign-in is over (signed out, run out, or ended by the office), the card is taken away on the next minute and no new one starts.
- **Client.** Deleting the account forgets its phones and their alert addresses. Signing out on the website now ends the sign-in on that browser only: before, it also signed the phone app out while its card kept running.
- **Staff.** A staff phone has the widget only and no card, so nothing was sent to it.
- **App.** An app that came to the front in the moment it started could wait with an empty screen. It looks once more after it begins to listen.

Known limit: a client who signs out in the app with no signal, and never opens it again, keeps getting the card of a visit (a job number and a time, no name or address). The app forgets the phone at its next open.

Migration: db/migrations/0145_glance_sign_in.sql
Test: db/tests/99_glance.sql. Rollback: none needed, the older site keeps working on this schema.
