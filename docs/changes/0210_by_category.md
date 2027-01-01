# 0210 Book by service: pick it, see the price, pick the day (REQ-148)

- Before, every request waited for staff to write a quote. Instant estimate rates could only show a range.
- Now a rate with a spread of 0 is a set price. When every chosen service has one, the home is an ordinary one, and the client gives the address and an email, the request answers with the quote itself at that price: already sent, ready to pick the day and sign. Tax, client tiers, a friend's code and a prize code work as on any quote.
- The page opens the quote at once only for a signed-in client or an email we do not know yet. For any other email the link goes to that inbox only, so nobody sees another person's discounts or books in their name.
- The same request sent twice within a day is the same quote.
- Anything else (commercial, extra work in the details, a size without a percent, outside the area, a phone number only, one service without a set price) is a request as before, and the page says we confirm the price first.
- The service cards on the site say "From $150" with **Book it**, or "We confirm the price first" with **Get a price**. The app shows the same.
- The client gets the quote email only, not a second "we got your request". Sales gets a notice, no follow-up To do.
- A service with no price at all opens one To do for an Admin (every hour it is looked at, one To do in total).
- No rates are set by this release: until an Admin sets one, the site works as before.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzz_by_category.sql`, `tests/e2e/quote-details.spec.ts`.
