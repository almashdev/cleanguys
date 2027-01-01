# 0214: the emails people expect

Before, several moments passed in silence: a message from the website, a request we could not do, a signed quote with no deposit, an email that came back. Four emails had a template that nothing sent. Now every email in the list is raised by something, once.

**Clients**
- A welcome at the first sign-in, and a notice when the phone number on the account changes. Everybody we knew before today counts as welcomed.
- A message from the website is answered at once, once a day for each address, without anything that was typed: no name, no words.
- A declined request comes with the reason. Nobody to write to? Sales read that they have to call. An unfinished form gets the link to finish when Sales press **Email the link to finish**, once: the privacy page says nothing writes to these people by itself.
- A signed quote with an open deposit gets one reminder after 20 hours.
- The visit reminder names the crew and the address, and a second one goes on the morning of the visit.
- Dispatch can ask for another day. The client says yes or no on the job page or in the app. One reminder after 24 hours; it closes after 72 hours or the evening before the visit, and Dispatch gets a To do. The crew took another job in the meantime? Then the visit stays, the client reads that we call, and Dispatch gets the To do. A job with no day yet is not asked about: Dispatch set its day under Schedule.
- A day the client asked for that passed with no answer is closed with a word to them. Dispatch hears an unanswered one again after four hours.
- **Book again** goes 60 days after a finished job. It is an offer email: it stays off while offer emails are off.

**Crew companies**
- One email on Monday morning: jobs finished, pay approved, pay to be reviewed, the week ahead.
- A change of the terms is announced at least 14 days ahead, and can be taken back. A new fee for a partner site is told by email, also when the standard fee in the settings changes. It counts for every job finished from then on, booked ones too, because the payout takes the fee of the day the job is finished.

**Staff**
- A lead nobody takes is announced again each hour in the daytime, up to five times, from the second time to Admins too.
- Amazon SES tells us about bounces and complaints at `/api/webhooks/ses`. The address gets no more email, and a To do asks Dispatch or Sales to call. Admins see the list on Logs. The topic can be shared with other companies: only an address we wrote to counts, and a complaint only about an email of ours. An email we could not send for a reason of our own opens one To do for the Admins, not one for each person.

**Fixed:** a visit whose crew or time changed on the same day lost its reminder.

- The password reset email is gone: clients sign in with a link or a code.
- Migrations 0214 (the emails) and 0215 (the guides). New settings: deposit reminder, repeat of a waiting lead, morning reminder, book again, new date reminder and end, weekly email, notice of terms.
- Needs one step on the server: the SNS topic of Amazon SES in `SES_EVENTS_TOPIC_ARN` (or the shared `SES_SNS_TOPIC_ARN`). Until then the route is shut and bounces stay unknown, as before.
- Left as it is: **Our fee (percent)** on Old crew list is used by no payout, so a change there tells nobody. The fee that counts is on Partner sites.
- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzz_emails_and_leads.sql, src/app/api/webhooks/ses/route.test.ts, src/emails/templates.test.ts

REQ-150. Requested by the owner.
