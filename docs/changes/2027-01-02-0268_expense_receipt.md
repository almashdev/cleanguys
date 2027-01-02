# 0268: receipts on expenses, and money back to the person who paid (almash REQ-150)

- **Anybody on staff sends one.** `expense_send` with a receipt waits for Finance and is not in the books. Another person books it (`expense_decide`) with its account and HST, or declines it with a reason.
- **Who paid.** A person's own money is owed on account 2230 until Finance write down that it went back (`expense_reimburse`). Nothing is sent from here. It can be undone with a reversal.
- **One's own.** Finance who type in their own expense do not book it: it waits like everybody's (an owner may).
- **Files.** In the private store under a key the server makes. Finance, Admin and the person who sent it can open it.
- **Costs that come back.** An expense can repeat every month or year; the page says when the next bill is missing.
- **Reminder.** `expense_reminder_on` on, `expense_reminder_day` 1: staff only, once a month.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_expense_receipt.sql`.
