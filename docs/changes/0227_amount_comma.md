# Change record: an amount typed as 12,50 is $12.50 (0227, app and kit 0.121.21)

- A phone set to a region that writes 12,50 has a comma on its number keys. The comma was taken out, so 12,50 became $1,250: in every amount of the website and the app (payments written down, refunds asked for, quotes, payouts, tips, gift cards, prices, costs).
- Database: `app.cents`, which reads every typed amount, takes a comma with one or two digits after it at the end as the point. $1,250 and 1,250.00 stay as they are.
- Site and app: the same rule in the amount an Admin confirms, a service's price and a partner site's minimum price (`amountText` of the kit). The app's amount fields turn the comma into a point while it is typed.
- Nothing already saved changes.
- Tests: `db/tests/99_amount_comma.sql`, `src/features/mobile/slices/confirm.test.ts` (platform REQ-120).
