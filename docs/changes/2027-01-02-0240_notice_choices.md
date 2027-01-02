# 0240: clients and crew companies choose what we send them

- **Before:** a client had one switch for texts and the Unsubscribe link of an offer. A crew company could switch off nothing.
- **Now:** **What we send you** in the client's Settings, on the crew company's Account page and in the older crew portal, on the website and in the app. For each kind: each email as it happens, one email a day, or none; texts and phone alerts on or off.
- **What they may change** is a list in the database (`app.notice_kind`). Client: the visit, reminders, after the job, offers. Crew: job offers, changes to their jobs (texts and alerts only), their site, their week. A notice with no kind always comes: quotes, agreements, bookings, changes, money, papers and sign-in.
- **The outboxes obey it**, not the code that sends: a trigger on the email, text and phone outbox reads the choice. The row stays with the reason (their choice), so Logs shows it. What already waits stops too. Updates in the account and notices in the crew portal still list it.
- **One email a day** goes at 17:00 (`notice_day_hour`) with a line for each notice. A visit and a job offer cannot wait for it.
- **Offers** is the same consent as the Unsubscribe link. Somebody who texted STOP must text START first.
- A notice they may change has a link to the choices in its footer. Every change is in the audit log, without the address.
- **Put right:** four crew notices (week, terms, terms cancelled, fee) were marked as client emails and could ring a client's phone with the same address.
- Nobody has chosen yet, so nothing changes until they do.

Test: `db/tests/99_zzz*_notice_choices.sql`, `src/features/notices/choices.test.ts`.
Migration: 0240. Guide: customer (Your account), fleet (Details to fix and damage claims), admin (Settings, logs and audit).
