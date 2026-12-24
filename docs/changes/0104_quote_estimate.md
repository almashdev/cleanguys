# 0104: Instant price range on the quote form

The form shows a price range before it is sent, only for services whose rates an Admin has filled in on Admin, Services (REQ-068). No rates are seeded, so nothing is shown until then.

- `app.quote_rate`: the price of a small, one storey job, the price of each extra storey, a percent added for each bigger size, and the spread.
- Middle = (base + storey price x extra storeys) x (100 + size percent) / 100. Low and high are the middle minus and plus the spread, rounded outward to `estimate_round_cents`. Before HST.
- No range for four storeys or more, a commercial property, or a size with no percent: those wait for the written quote.
- The range is worked out in the database and kept on the request for staff and the client. A range sent by a browser is ignored.
- Each change of a rate is in the audit log. Settings: `estimate_round_cents`, `estimates_per_hour`.

Test: `db/tests/99_quote_details.sql`. Rollback: empty the base prices.
