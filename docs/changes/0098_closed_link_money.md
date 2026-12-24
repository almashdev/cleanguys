# 0098: Money taken on a closed card link is recorded

Pressing Pay again closes the older card link. A client who finished in the older card form paid, and the payment stood only in the unlinked list. `app.payreq_settle` now records it like any other payment when the money was really taken and the amount matches; a card only authorized still books nothing. It books the job, Finance hears about it, and a tip whose link had closed counts.

Found in a review of the same payment code in another build. Tests: `db/tests/99_closed_link_money.sql`. Rollback: none needed.
