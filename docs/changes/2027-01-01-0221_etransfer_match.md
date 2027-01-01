# 0221: e-Transfers matched with what is owed (almash REQ-150)

- **Bank emails.** `app.bank_receipt` and its functions are the kit's (bank-receipt), with this business's hooks: an invoice, a deposit of a booked job or a deposit of a signed quote. A bank email is recorded by itself only when the switch is on (it ships off) and the sender's signature, the amount, the person and one open balance all agree. The rest waits for Finance.
- **Receipts and deposits.** `payment_manual` also takes a deposit of a quote, and refuses money that is on a bank email already or more than is open, unless the person says so (`anyway`).
- **It did not work.** `etransfer_declined` tells the client why and what is left. It refuses while a bank email that may be this money waits.
- **Put right.** `payment_fix` takes a typed payment back, changes its amount or moves it. The old payment stays as `canceled`, the ledger gets a reversal, the invoice opens again with a new due date and reminders count from that day. Crew pay and its month stay as they are; Finance gets the To do `crew_pay_look`.
- **Which invoice.** A job with two open invoices: the bank email, a payment by hand, a move and a decline all keep the invoice that was chosen (`invoice_id`, `ref`). With none named, a payment by hand goes to the newest; a move and a decline ask.
- **A deposit in parts.** `deposit_in` counts card, gift card and hand payments, so the parts together book the quote. A quote with a part paid stays open past its day (`quote_open`). The client is asked for the rest after about a day and after four; after seven Finance gets one To do (`deposit_part`). A client who says it is sent keeps the quote open for as long as Finance's To do is open. Saying it did not work gives the client five more days.
- **A quote that ends with money in.** Taken back or declined: Finance gets "Give back or move" (`deposit_give_back`). Payments lists payments on quotes with no job, and **I gave it back to the client** closes it.
- **What follows from a payment put right.** A partner's commission counts the missing money until the job is paid again. The crew pay To do says when the payout goes, or that it went already. A payment written on a job number is posted on that job in the books (before, on Unallocated; old entries are not rewritten).
- **Left as it was.** No automatic reminder for a deposit that was taken back on a booked job: the correction email carries the amount and the button, and the final invoice includes it.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql`.
