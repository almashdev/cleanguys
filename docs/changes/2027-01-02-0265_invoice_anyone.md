# 0265: invoices to any person or company (almash REQ-150)

- **The invoice.** `app.invoice_write` takes a name or a company, an email, up to 30 lines, HST per line and a due date. Each line is rounded to the cent, then the HST is taken once on the lines that carry it. Example: 2 x $100.00 with HST and $50.00 without is $250.00 before tax, $26.00 HST, $276.00. The same form sent twice (`request_key`) is one invoice.
- **The same table.** It is a row of `cleanguys_invoices` with no job, so the pay link, the card page, gift cards, e-Transfers, the receipt email and the books work as they do for a job.
- **Books.** Cash basis, as before: money is income when it comes in, with its HST part on 2100. Nothing is posted when an invoice is written or cancelled.
- **Cancel, remind, refund.** An invoice with money on it cannot be cancelled. A refund goes through the same limit and approval as a job's.
- **Split a payment by hand.** `payment_fix` with `split` leaves part on its number and moves the rest. The ledger gets a reversal and two entries, and both clients get an email.
- **Switch.** `invoice_any_reminders_on`, off: a past due one becomes a To do for Finance. On: the client gets the same reminders as for a job.
- **Left as it was.** An invoice that was paid and then refunded stays paid.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_invoice_anyone.sql`.
