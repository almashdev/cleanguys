# 0137 Refunds with a lost answer (REQ-012)

- An approved refund stays open until the card processor says yes or no. Before, a lost answer marked it failed, staff asked again, and a part refund could go out twice.
- Approvals (website and app) shows No clear answer yet with a **Check again** button: the same ask and the same key, so the processor returns the first refund. Finance within their limit, an Admin any. Finance get a To-do.
- One server function sends every refund (`src/server/refund.ts`); the website, the app and the gift card desk use it.
- Only the refund itself closes its ask. Before, any refund on the same payment closed every approved ask.
- A refund the processor still works on counts as given back. If it fails later, the ask shows failed and Finance get a To-do.
- A voided gift card's refund that failed gets a new key on the next try.
- The Airwallex webhook sent refund and chargeback events to the database in the wrong shape, so none could be recorded. Fixed.
- The books called account 1000 by an old processor's name. It is Card processor balance now.
- The To-do for a problem a client reports says it in words.

Test: db/tests/19_job_money.sql, db/tests/35_gift_cards.sql, src/server/refund.test.ts, src/app/api/webhooks/airwallex/route.test.ts, src/features/mobile/slices/staff.test.ts, tests/e2e/quote-to-job.spec.ts.

Schema marker 0137.

## For staff
- Finance: when the card company gives no clear answer, press Check again on Approvals. The refund is never sent twice.
