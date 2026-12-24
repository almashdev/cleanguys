# CleanGuys parity gaps against CarmaCars (REQ-068)

Owner (Dec 5): "Make sure every Almash build is just as nice if not nicer than the CarmaCars build in terms of features and processes and flows and interactive aspects and layout and pages and search-ability" and "There's a lot of gaps, not just that. Fill them".

Method: route walk of CarmaCars `main` (`web/src/app`) against this repo's `src/app` (Dec 5), then a check of the data each desk needs. A route that is missing by name was looked up by business noun first. Status: **done** (this PR, migration 0064), **kit** (built in `packages/kit` by the parity-kit thread; wired here when its tag lands), **open** (planned, needs its own migration), **n/a** (does not fit, with the reason).

| ID | CarmaCars behaviour | CleanGuys behaviour before | Fix | Status |
|---|---|---|---|---|
| D1 | Unanswered desk: texts with no reply, calls not called back, late marked | Only a count in the hub API; no page | `/staff/unanswered` (new leads and texts, oldest first, late marked), `app.unanswered_list` | done |
| D2 | Messages inbox: every text thread | Texts only inside the lead pop-up | `/staff/messages`, `app.messages_list` (read; replies stay in the hub, no phone key here) | done |
| D3 | Live desk | Visitors page only | `/staff/live`: visitors, waiting leads and texts, To dos, alerts, jobs today, crews clocked in, open problems | done |
| D4 | KPIs and Reports | None | `/staff/kpis` (7, 30, 90 days): leads, quotes, accept rate, jobs, value, paid, tips, problems, top services | done |
| D5 | Search across the portal | Jobs list search only | `/staff/search`: leads, jobs, quotes, clients, crew companies | done |
| D6 | Incidents desk | Crew problems (`app.job_issue`) only on the job page | `/staff/incidents` with the existing Send answer action | done |
| D7 | Tasks desk | `/staff/todos` exists (To do) | Same feature under the brand's own noun | n/a (exists) |
| D8 | Alerts, audit, bug reports, academy, guide | Exist | none | n/a (exists) |
| D9 | Referral partners desk | `app.role_referral` links a lead to a crew company only; no partner or payout model | Port CarmaCars referral partners (own migration, desk, emails) | open |
| D10 | Check-ins desk (handover photos) | Before and after job photos exist (`cleanguys_job_photos`) inside the job page | `/staff/check-ins` (0065): the last two weeks of jobs with before, during and after photo counts, jobs missing a photo first. No alert yet: a missing-photo To do from the minute tick is the next step | done (desk), alert open |
| D11 | Company documents desk (Admin) | Subcontractor documents only (`app.sub_document`); company's own insurance, WSIB, agreements are not kept | `/staff/company-documents` (Admin, 0071): kinds, end date, file versions, 30/7/0 day alert `staff_company_document_due`. Text-to-sign not built | done |
| D12 | Reviews desk and review requests | Client rating on a job (`app.sub_rating`), shown to staff on the job | Review request email a day after the job is done (`client_review_request`, hourly tick), `/review/<token>` page with a Google link on 4 and 5 stars, `/staff/reviews` desk (0066) | done |
| D13 | Timesheet, schedules, payroll | Crew clock exists; no staff payroll (CleanGuys has no paid staff in the portal) | Not needed until staff are paid through the portal | n/a (no paid staff here) |
| D14 | Hiring desk | Hub owns hiring by rule; `/careers` syncs from the hub | none | n/a (rule) |
| D15 | Townhall deck | Almash weekly deck lives in the hub | none | n/a |
| P1 | `/how-it-works` with HowTo JSON-LD | None (the `/guide` page is a manual) | `/how-it-works`, in sitemap, llms.txt and the page list | done |
| P2 | `/cancellation-policy` | Rules in the FAQ and the agreement only | `/cancellation-policy`, numbers read live from the settings the database applies (`cancel_policy`) | done |
| P3 | Link expired and two-step pages | Private links answer a plain error | `/link-expired`: friendly page, noindex, links to sign in, contact and a new estimate. No self-serve form: staff resend from the job | done |
| P4 | Gift cards | None | `/gift-cards` (buy, balance), used on a quote or invoice, refunds back to the card, `/staff/gift-cards` desk, liability account 2300 (mig 0105). Off until an Admin turns it on. The wallet pass is not built | done |
| P5 | On-site search | None | Header search dialog (`/` or Ctrl+K), list at `/api/search/index` (migration 0067 PR) | done |
| P6 | Live chat with AI, hand-back, escalation | None | Public bubble, `/staff/chat` inbox, server's own model, hand-over alert (migration 0067) | done |
| P7 | Visitor map and pulse | Visitors table only | Kit module | kit |
| P8 | Portal sounds, What's new | None | Kit modules | kit |
| A1 | Account notifications | Only the last 10 updates on the dashboard | `/account/notifications` (Updates): the last 30, from the same record the emails use | done |
| A2 | Account guide | Public `/guide` only | `/account/guide` inside the account | done |
| A3 | Account profile | `/account/settings` has details, text choice and delete | Same feature under the brand's own page | n/a (exists) |
| A4 | Account rewards (stamp card) | None (prize games are for visitors) | Tiers from paid jobs, birthday code, holiday promo codes (mig 0096, REQ-056); the wallet pass is not built | done |
| A5 | Account documents, gift cards, incidents | Documents list on the dashboard | `/account/documents` with PDFs; a problem report with photos on the job, answered from `/staff/incidents` with a free visit (mig 0107) | done |
| K1 | Kit | `packages/kit` at 0.1.7 | Re-vendored to 0.4.2 (almash bc78916), SES only | done |
| K2 | REQ-178 pop-up (R48 item 7) | Not checked yet | Check after the re-vendor | open |
| E1 | Every feature ships its emails | The new desks send nothing (read only) | n/a for D1 to D6 and P1, P2, A1, A2; D9 to D12 and A4 carry their own | n/a |

## Next in this branch
D10 check-ins, D12 review page and desk, then D11 and D9 and A4 (each its own migration), after the kit tags land.
