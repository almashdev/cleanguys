# Change record: an amount typed as 12,50 is $12.50 (0227, app and kit 0.121.23)

- A phone set to a region that writes 12,50 has a comma on its number keys. The comma was taken out, so 12,50 became $1,250: in every amount of the website and the app (payments written down, refunds asked for, quotes, payouts, tips, gift cards, prices, costs).
- Database: `app.cents`, which reads every typed amount, reads a comma with three digits after it as thousands ($1,250 and 1,250.00 stay as they are) and any other single comma as the point. 1.250,00 is $1,250.00.
- Site and app: the same rule in the amount an Admin confirms, a service's price and a partner site's minimum price (`amountText` of the kit). The app's amount fields show what was typed and read it with the same rule.
- Nothing already saved changes.
- Tests: `db/tests/99_amount_comma.sql`, `src/features/mobile/slices/confirm.test.ts` (platform REQ-120).
