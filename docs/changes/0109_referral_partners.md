# 0109: Referral partners (D9, REQ-068)

Realtors, property managers and cleaners who send clients. (A subcontractor's own site is also called a partner site: that is something else.)

- **Desk**, `/staff/referrals`: Sales add a partner, pause them or send a new private link; Finance prepare payouts; each partner has a statement by job.
- **Link and code**: `/quote?ref=CODE` fills the optional Referral code field. The lead shows who sent it, and Sales can add a code to a lead that called. A wrong code never stops a client. Partners cannot refer themselves or someone who already had a job.
- **Commission** (`referral_commission_bp`, 5% to start, before tax) is earned when the job is done and paid in full. A refund or an open dispute takes back the same share. The rate of a job stays as it was when it was earned.
- **Payouts**: Finance get a To-do from `referral_payout_min_cents`. A prepared payout waits `referral_hold_days`, then follows the same path as every payout: approval for a verified bank account, or a To-do to send it by e-Transfer. A refund cancels one that has not left; after it left, the next commissions make it up.
- **The partner's page**, `/refer/<private link>`: numbers only, never who the client is.
- **Books**: account 5110 Referral commissions against 2000, posted by the usual sweep.

Tables `app.referral_partner`, `app.referral_earning` (append only), column `app.lead.referral_partner_id`.
Test: `db/tests/38_referral_partners.sql`. Rollback: the previous image works on this schema.
