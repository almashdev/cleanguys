# 0141 Card account messages (REQ-012)

- The Airwallex account is shared, so this site also hears of disputes on other sites' payments. A dispute of a payment it does not know is ignored. Before, it was stored, with no job and no way to answer it.
- A dispute already on record is still followed to its end, also when a later message names no payment.
- A refund the bank returns after it went through leaves the books alone and opens one To-do for Finance (0137). Checked again, no change needed.
- The webhook reads refunds and disputes through the kit (`airwallexRecordCalls`). A refund or dispute that Airwallex cannot find yet answers 500, so Airwallex sends it again.
- Kit 0.65.1: calm page recovery, older browsers, one date format in code (`isoDay`), room under the footer.

The ledger's account 1000 is now called "Card processor balance" (it named one company).

Test: db/tests/27_r48_port.sql, db/tests/19_job_money.sql, src/app/api/webhooks/airwallex/route.test.ts.

Schema marker 0141.
