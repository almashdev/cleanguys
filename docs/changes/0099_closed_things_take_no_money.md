# 0099: A thing that is closed takes no money (REQ-068)

An invoice cancelled while its card form was open turned paid when the card went through, and a declined, expired or withdrawn quote could still be booked by its open deposit link.

- `app.payreq_payable(reference)` is the one rule for what may be paid: a sent or accepted quote with its deposit open, an open invoice, a waiting tip, and never a cancelled job.
- Links close with what they were for: an invoice voided, paid or changed in amount, a new invoice (closes the deposit link and older invoices' links of the same job), a quote that leaves "sent" without a booking or gets a new deposit, a cancelled job, a tip replaced by another one.
- `app.payreq_settle` asks the rule before the card is captured, so the kit lets the card go. `payreq_paid`, `payment_intent_event`, `invoice_settle` and `quote_book` refuse the same states.
- A payment by hand closes the invoice's open card link: the link asked for the old amount.
- Money that arrives all the same books nothing: one Finance to-do per link. On Payments, Finance now matches a payment to a job or marks it given back (`payment_match`); the page listed these payments with no action before.
- A deposit started before the quote's last minute may finish: the quote waits for the open card form (two hours at most), then expires on the next hourly run.
- A new total on a signed quote asks for a new signature.
- A paid invoice cannot be set back to void or sent. A refund is made on the job.

Test: `db/tests/35_closed_things.sql`. Rollback: the previous image works on this schema.
