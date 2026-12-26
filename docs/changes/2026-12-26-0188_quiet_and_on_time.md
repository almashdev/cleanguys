# Payout only for crews, nobody waits in silence, no late mail, quiet phones at night (REQ-108, REQ-112)

Before:
- The older crew portal in the app got the price of the client on open jobs, and gross and fee on earnings.
- A visitor who asked for a person in the chat heard nothing more when nobody answered.
- "Your crew comes tomorrow" could leave after a mail outage, on a day when it is no longer true.
- Phone alerts that can wait rang at night.
- The text check of the agents let through a promised refund or credit, "do not pay yet" and "nobody is here".
- Five scheduled jobs said "finished" when their one step had failed.

Now (0188):
- A crew gets its own payout only: the one agreed for the job, then the stored one. Without one it reads "Not set yet".
- After 60 minutes the visitor gets one short message (by email when the page is closed) and every Admin an alert. The chat still counts as unanswered.
- A reminder for a day that has come, and "on the way" or "started" older than two hours, are dropped.
- Alerts that can wait rest from 10 p.m. to 8 a.m. Toronto time. Urgent ones and a test alert ring at once.
- The chat message goes only to somebody who asked for a person and still has a question open.
- Mail that waits because the provider refuses, is off or is at its cap tells the Admins after three runs.
- A caption of the social plan opens with the work and the place people search for.
- The hours and minutes are settings.
- Outbox, IndexNow, Search Console, forecast and notes jobs fail when nothing was done, with the reason. A subject the model cannot write is tried once a day, not every hour.

Also: the quote form is filled in for a signed-in client, and the bubbles of the home page no longer lie on its words on phones and tablets.

Every portal page was looked at from 320 to 767 px beside the same app screen. Fixed: the quantity and price of a quote line stood outside a phone's screen, job numbers broke in two, black and green both marked a choice, service and email names showed as codes, a phone number showed raw, two buttons were too small for their words, and the app asked for a birthday as "06-15" (now a month and a day from a list). Kit 0.99.19.

Test: `db/tests/99_zzzzzzzzzzzz_quiet_and_on_time.sql`, `src/server/tick-fails.test.ts`.
