# 0166 A greeting on every holiday (almash REQ-132)

- From the shared kit (`holiday-greetings`, almash `docs/changes/kit-0.85.0.md`). On the day of each of 25 holidays every client who agreed to offers gets one email, between 10:00 and 18:00 Toronto, never late.
- The gift is a promo code: 5 percent off, at most $50, for 14 days. `app.promo_code` has two new limits, `max_cents` and `once_per_client`. A client whose job is cancelled can use the code again. A quote still takes one discount: the larger of the code and the tier. Visits that repeat after the job are priced without it. It works on CleanGuys' own quotes only.
- No points: client rewards are a tier read from paid jobs, with no points on file. The greeting names none.
- Left out: staff, crews, test addresses, clients of a partner site only, and anyone with an open invoice, reported problem, damage claim or dispute.
- Off. It needs the mailing address, **Send offer emails** in Settings, and **Send a greeting on each holiday** on Promo codes, Holiday greetings. Without the first two no run is opened.
- Greetings stop for the day once the mail sent and waiting reaches half of `ses_daily_cap` (200 as it ships, so at most 100 emails). The other half is kept for sign-in links, invoices and job notices. Clients not reached that day are skipped. To greet more people, raise the limit first.
- A greeting that waits in the outbox past its day is dropped, also while offer emails are off.
- Admin only, and each save is in the audit log with the values before and after. The phone app shows the codes; the greetings are set on the website.
- Test: `db/tests/34_client_rewards.sql`, `src/emails/templates.test.ts`.
- Rollback: put the previous site version back. The tables may stay: nothing opens a run without the site's minute job.
