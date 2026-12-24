# 0096 Client rewards (REQ-056)

- Tier from the last 12 months of paid jobs: Member; Silver at 2 jobs or $750 (5 percent off every quote); Gold at 5 jobs or $2,000 (8 percent). Refunds and tips do not count. It is worked out from the jobs and payments on file: no points ledger, no new table.
- Birthday (month and day only, optional): a code of the client's own, 10 percent, one use, 30 days. It lives in `app.promo_code` with a client on it, so another client cannot use it and it cannot sit on two quotes.
- Holiday: an ordinary promo code between two dates, as before.
- Never stacked: `app.quote_recalc` takes the larger of the tier and the code. The tier is kept from the day the quote is sent. A hand-set price and a partner-site quote have no tier. Accepted quotes, jobs and invoices never change.
- Email `client_birthday_code`: marketing, so only with marketing consent and once the mailing address is set. Without consent the code still shows in the account.
- Seen by: the client (account and app), Sales, Finance and Admin (lead, quote, job). Not Dispatch, not Crew.
- Settings, section Rewards: nine values, Admin only.

Test: db/tests/34_client_rewards.sql, src/features/client/rewards.test.ts, src/emails/templates.test.ts.

Schema marker 0096.

## For clients
- Your account shows your rewards tier and what is left to the next one.
- Add your birthday in Settings to get your own discount code that day.

## For staff
- Leads, quotes and jobs show the client's rewards tier. Its discount comes off new quotes by itself.
- Admin: Settings, Rewards sets the tiers and the birthday code.
