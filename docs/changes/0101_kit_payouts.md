# 0101: Payouts work with the new kit

REQ-050. The kit bump to 0.53.0 changes the job that sends approved payouts, and this migration goes out in the same deploy (kit 0.50.0, REQ-112).

- The wallet is read first and pays what fits, oldest approval first. What waits is one To do that closes itself.
- A failed transfer goes again under a new request id. A payout that was tried is looked up at Airwallex first and is never asked for by hand.
- A payout stopped by a refund or a dispute, or sent and not paid, gets one To do. Payout To dos close themselves.
- Money still moves only for a payout a person approved.

Test: `db/tests/99_payouts_airwallex.sql`. Rollback: none needed, the older site keeps working on this schema.

## For staff

- Admin and Finance: a To do tells you when approved payouts wait for money in the wallet.
