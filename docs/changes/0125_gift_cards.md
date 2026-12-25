# 0125 Gift cards (REQ-068, P4)

- Off by default (`gift_cards_on`). `/gift-cards` sells one through the pay page; it is emailed on the day chosen at 9 in the morning, Toronto time. Amounts are settings ($25 to $500).
- The balance is integer cents on `app.gift_card`, moved only by `app.gift_move_add` under a row lock, with a check that it is never below zero. Every move is in `app.gift_move`.
- Used on a signed quote (it can cover the deposit and book the job) or an open invoice, in full or in part. It is a payment with method `gift_card`, so totals, receipts and invoices need no second path. Not on partner-site jobs.
- A refund of a gift card payment goes back on the card. A quote that ends before it is booked gives the money back.
- No end date: a gift card never expires in Ontario.
- Books: a sale is owed on account 2300, with no revenue and no HST. Using it moves 2300 to revenue and HST. A free card is a 5220 cost.
- Desk `/staff/gift-cards`: Sales look up; Finance and Admin give a free one (Finance to $100 a card and $500 in 30 days each, both settings), record an e-transfer, send again, void, and give the money of a voided card back. Every step needs a reason or is in the audit log. Staff never see the whole code.
- Also fixed: a refund left from the bank account in the books whatever the payment came in on (`app.ledger_refund`).

Test: db/tests/35_gift_cards.sql (with two real sessions using one card at the same moment), tests/e2e/client-more.spec.ts.

Schema marker 0125.

## For clients
- Use a gift card on your quote or invoice, all at once or a part at a time.

## For staff
- Finance: look up, give, send again and void gift cards from Payments.
- Admin: Settings, Gift cards turns the sale on and sets the amounts.
