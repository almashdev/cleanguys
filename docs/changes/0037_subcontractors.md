# 0037 Subcontractors

Release: R3 part 1 (subcontractors and partner sites). Migration `db/migrations/0037_subcontractors.sql`, DB test `db/tests/20_subcontractors.sql`. From CarmaCars 0022 and 0344 (supplier application and approval), 0821 and 0823 (onboarding checklist), 0205 and 0640 (supplier agreement), 0029 and 0150 (supplier portal), 0006, 0020, 0880 and 1051 (field jobs and the assignment gate), 0930 (one Today list), 0151 (field pay), 0046 (partner insurance expiry), 0007 (owner payouts with a hold). Kit payments (Connect payouts) and kit esign are used as they are. New for CleanGuys (not in the inventory): offers to several companies with first come, the margin, the per-service checklist, quality flags that pause a company.

**What.**
- CleanGuys does no work in house; every job goes to a subcontractor company. The company rows stay in `public.cleanguys_fleets` (live rows kept, extended in place) with a status flow: applied, onboarding, active, paused (documents or quality), declined, suspended.
- Public application (`app.sub_apply`, rate limited, bot check on the server), Dispatch approve or decline with a reason.
- Portal sign-in by a one-use email link and a session (`app.sub_login`, `app.sub_session`, only SHA-256 hashes kept; suspending a company ends its sessions at once).
- Onboarding steps checked in the database (`app.sub_steps`): business details, services and areas, insurance and WSIB proof with expiry (reviewed by Dispatch), a Connect payout account (bank details only ever on the provider's page), the subcontractor agreement signed online. Every step done: active by itself (`app.sub_refresh`).
- Offers (`app.job_offer`): first come to every active company with the service and the area, or assigned to chosen companies; payout defaults to the price before tax less `sub_margin_pct`; offers close after `sub_offer_hours` or at the start of the job day; no yes leaves a Dispatch To-do.
- The job day in the portal: address and client first name only once accepted, the checklist by service (`sub_checklists`), before and after photos, on the way, started, done. Done needs a before and an after photo and every checklist line.
- Problems reported on a job (`app.job_issue`) open an urgent Dispatch To-do and are answered on the job.
- Payouts per job (`app.sub_payout`): the offer payout (CleanGuys keeps the rest); Finance approve up to `sub_payout_finance_limit_cents`, an Admin above; never while a problem or a major flag on the job is open; approved payouts are queued in the kit's `app.payout` for the company and sent by the tick after `sub_payout_hold_days`.
- Ratings by Dispatch and by the client; a rating at or below `sub_low_rating` raises a flag; `sub_flags_pause` open flags in 90 days pause the company.
- Documents near expiry are flagged once (`sub_doc_warn_days`); expired ones pause the company until a new one is approved.
- Every step tells the company by email (CleanGuys look) and in the portal bell (`app.sub_notice`); urgent ones (a job assigned or taken back close to the day) also by text on the shared line.

**Settings** (section subcontractors): `sub_margin_pct` 30, `sub_offer_hours` 24, `sub_payout_hold_days` 3, `sub_payout_finance_limit_cents` 150000, `sub_doc_warn_days` 30, `sub_flags_pause` 3, `sub_low_rating` 2, `sub_login_minutes` 15, `sub_session_days` 30, `sub_checklists`.

**Schema marker** 0037.
