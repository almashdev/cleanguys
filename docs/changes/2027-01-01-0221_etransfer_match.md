# 0221: e-Transfers matched with what is owed (almash REQ-150)

- **Bank emails.** `app.bank_receipt` and its functions are the kit's (bank-receipt), with this business's hooks: an invoice, a deposit of a booked job or a deposit of a signed quote. A bank email is recorded by itself only when the switch is on (it ships off) and the sender's signature, the amount, the person and one open balance all agree. The rest waits for Finance.
- **Receipts and deposits.** `payment_manual` also takes a deposit of a quote, and refuses money that is on a bank email already or more than is open, unless the person says so (`anyway`).
- **It did not work.** `etransfer_declined` tells the client why and what is left. It refuses while a bank email that may be this money waits.
- **Put right.** `payment_fix` takes a typed payment back, changes its amount or moves it. The old payment stays as `canceled`, the ledger gets a reversal, the invoice opens again with a new due date and reminders count from that day. Crew pay and its month stay as they are; Finance gets the To do `crew_pay_look`.
- **Left as it was.** No automatic reminder for a deposit that was taken back on a booked job: the correction email carries the amount and the button, and the final invoice includes it.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql`.
