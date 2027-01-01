# 0217 The first set prices: outside windows, gutters, snow (REQ-148)

- Before, no service had a set price, so nobody could book without waiting for a quote.
- Now three do, as the owner approved on January 1, 2027. Before HST, each worked out and rounded up to the next $5:
  - **Window cleaning, outside only:** $149 for a small home on one storey, $50 for each extra storey, 25 percent more for a medium home, 60 percent for a large one.
  - **Gutter cleaning:** $149, $40 for each extra storey, 20 and 50 percent.
  - **Snow removal, one visit:** $60 for one car, 35 percent more for two, double for three or four.
- Example: 2 storeys and 2,000 sq ft is $250 for outside windows and $230 for gutters.
- Every other service, over 4,000 sq ft, four storeys or more and commercial sites stay quoted.
- A price can say what it covers (new box **What it covers** under Services, Instant estimate rates). It shows on the service card, in the form, in the app and on the quote the client signs, so nobody books inside windows by mistake. Extra work written in the details is quoted as before.
- A price an Admin already saved is not changed. An Admin can change any of these.

The same words reach the quote email, the agreement, the job and the invoice, and a quote a person finishes. The chat and the agents know that some services book at once.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzz_by_category.sql` (the prices worked by hand), `db/tests/99_quote_details.sql`, `src/features/quote/quote.test.ts`.
