# 0074 Subcontractor payouts through Airwallex (REQ-088)

The kit's `sql/airwallex-payout.sql.tmpl` (kit 0.16, ported from the reference platform's payouts) as it is: `app.payout_bank` (a payee's Canadian bank account, the number encrypted by the server with the kit's field-crypto), `app.payout_approve`, the claim under a row lock with the payout's own request id, `app.payout_awx_result` and a switch. The kit's grants to the server role are taken back (0059): the tick reaches the functions through `public.server` (`kit_payout_awx_*`).

CleanGuys parts:
- `sub_bank`, `sub_bank_save`: a subcontractor company gives its bank account on its account page. It completes the payouts onboarding step (before this a company could not finish onboarding, because processor payout accounts are not offered) and gives the Admins a To do to verify it.
- `sub_payout_decide`: Finance's or an Admin's approval on Payouts also approves the payout for Airwallex when the company's bank account is verified and the switch is on.
- `payout_hand_todo_retire`: an approval for Airwallex retires the payout's open hand-payment To do without recording a hand payment, so a payout never has two ways out.
- Guards on the kit template: a payout with an open hand-payment To do is never claimed; a new bank account clears the approval of payouts tied to the old one; with no Airwallex key the tick turns the switch off (`payout_awx_no_key`) so approved payouts get their hand To do; an Admin approval refuses a job with an open problem or major flag, like Finance's.
- Admin door: `payout_approvals`, `payout_bank_verify`, `payout_approve`, `payout_switch` (page `/admin/payouts`).

A company with no verified account, or the switch off, keeps the manual e-Transfer To do (0058). Owner step: none for the key (`almash up cleanguys` makes `FIELD_KEY_1`); the Airwallex key must also have Payouts permissions.
