# 0033 Payments on jobs, refunds, changes and notices

Release: R2. Migration `db/migrations/0033_job_money.sql`, DB test `db/tests/19_job_money.sql`. From CarmaCars 0250 (refund limits and approvals), 0230 (notices per booking moment), 0300 (balance chase), 0410 (change requests and extensions), 0420 (cancellation tiers), 0096 (text alerts), 0466 (digests), 0390 (account deletion).

**What.**
- Invoices get a number and a private pay link (`/invoice/<link>`); the old card checkout is replaced by kit pay links. Staff make the balance invoice of a job (quote total plus extra charges, less what was paid); paid in full, the invoice and then the job are paid.
- Manual payments (cash, e-transfer, cheque) within the role limit: Finance $5,000, Admin $50,000, Sales and Dispatch none.
- Refunds of card payments: Finance up to `refund_finance_limit_cents` ($250); above it an Admin approves, never the person who asked.
- Extra charges after the job and added hours (`added_hour_cents`), each emailed to the client; after the invoice, an extra charge is its own invoice.
- Client change requests (a new date at the same price, or added hours) answered by Dispatch; cancellations with fee tiers (`cancel_free_hours`, `cancel_late_hours`, `cancel_mid_fee_pct`, `cancel_late_fee_pct`), the fee only ever taken from a deposit paid; a staff cancellation gives everything back. Refunds owed go to Finance on the Approvals page.
- The balance chase (`balance_chase_days`): an email, then an email and text, then a Finance To-do.
- Urgent notices also go by text on the shared line (`texts_urgent_on`): a failed card, crew on the way, job done, a job we cancelled, the second invoice reminder. Texts wait in `app.text_outbox` for the tick; older than a day they are never sent.
- The morning digest for each staff member with their role's counts (`digest_hour`).
- The client's own pages read through the server: account, job, documents, updates (the emails they were sent), profile, delete my account (refused in plain words while a job is booked or an invoice is open).

**Schema marker** 0033.
