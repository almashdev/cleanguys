# CleanGuys: notification registry (generated Dec 5 2026)

Source: this repo's email catalogue plus the kit investor emails. Reference: the CarmaCars alert matrix. Email goes through the notification outbox (Amazon SES).

- Portals: public site, client account, subcontractor (crew) portal, staff, admin, investor
- Phone alerts: clients (every transactional client email) and crew companies (every portal notice), through Firebase (0070_phone_alerts.sql, 0143_glance.sql). Staff and investors: none yet
- Widget, Lock Screen and Dynamic Island card: 0143_glance.sql, src/features/mobile/glance-view.ts
- What each event shows on a phone and the page a tap opens: map.json, checked by `npm run check:notifications`
- SMS: text_outbox through the hub gateway (tick.ts; app.outbox_urgent_text). A lead with a phone number only: up to four texts by day, off until an Admin turns it on (app.lead_text_go, 0242)
- What a client or a crew company chose (0240): app.notice_kind lists what they may change; the three outboxes obey it. A notice with no kind always comes
- In-app: notifications table (0010_notifications.sql); no rule table

## Emails

| Code | Goes to | Category | Moment | Wired in code |
| --- | --- | --- | --- | --- |
| `account_sign_in_link` | account | account | Your CleanGuys sign-in link | yes |
| `account_security_notice` | account | account | A change to your CleanGuys account (the phone number on it changed, app.client_profile_save; a sign-in from a new device, app.sign_in_seen) | yes |
| `account_merged` | account | account | Your CleanGuys accounts are now one (an Admin merged two accounts of one client, or took it back; both addresses are told once, app._merge_tell) | yes |
| `client_account_created` | client | transactional | Welcome to CleanGuys (the first sign-in; app.client_welcome) | yes |
| `client_continue_request` | client | transactional | Finish your CleanGuys quote request (Sales press Email the link to finish on a lead from an unfinished form, once; app.lead_finish_link) | yes |
| `client_request_received` | client | transactional | We got your quote request | yes |
| `client_game_code` | client | transactional | Your CleanGuys prize code | yes |
| `client_game_code_reminder` | client | marketing | Your CleanGuys prize code ends soon | yes |
| `staff_quote_request_new` | staff | staff | New quote request | yes |
| `staff_request_waiting` | staff | staff | A request is waiting with no owner | yes |
| `staff_site_alert` | staff | staff | CleanGuys site check is failing | yes |
| `staff_site_recovered` | staff | staff | CleanGuys site is back | yes |
| `staff_job_failed` | staff | staff | Scheduled task failed | yes |
| `client_quote_ready` | client | transactional | Your CleanGuys quote is ready | yes |
| `client_job_scheduled` | client | transactional | Your CleanGuys job is booked | yes |
| `client_day_summary` | client | transactional | Your CleanGuys day in one email (17:00, only for who chose one email a day; app.job_notice_day) | yes |
| `client_job_reminder` | client | transactional | Your CleanGuys crew comes tomorrow | yes |
| `client_job_en_route` | client | transactional | Your CleanGuys crew is on the way | yes |
| `client_job_started` | client | transactional | Your CleanGuys crew has started | yes |
| `client_job_completed` | client | transactional | Your CleanGuys job is done | yes |
| `client_invoice_ready` | client | transactional | Your CleanGuys invoice | yes |
| `client_invoice_paid` | client | transactional | Payment received, thank you | yes |
| `client_invoice_cancelled` | client | transactional | Your invoice is cancelled (an invoice to anyone or of a month of repeat visits; app.invoice_void) | yes |
| `client_card_on` | client | transactional | Your card pays your repeat visits (the client ticked the box while paying; app.card_landed) | yes |
| `client_card_off` | client | transactional | Your card is off (the client, Finance or the end of the billing; app.card_end) | yes |
| `crew_company_approved` | crew | transactional | Your company is active on CleanGuys | yes |
| `client_quote_reminder` | client | transactional | Your CleanGuys quote ends soon | yes |
| `client_quote_expired` | client | transactional | Your CleanGuys quote has ended | yes |
| `client_quote_withdrawn` | client | transactional | Your CleanGuys quote was withdrawn | yes |
| `client_agreement_signed` | client | transactional | Your CleanGuys service agreement is signed | yes |
| `client_booking_confirmed` | client | transactional | You are booked with CleanGuys | yes |
| `client_payment_receipt` | client | transactional | Your CleanGuys receipt | yes |
| `client_etransfer_declined` | client | transactional | Your e-Transfer did not work | yes |
| `client_payment_corrected` | client | transactional | We put a payment right | yes |
| `client_payment_failed` | client | transactional | Your card did not go through | yes |
| `client_refund_issued` | client | transactional | Your CleanGuys refund is on its way | yes |
| `client_extra_charge` | client | transactional | The price of your CleanGuys job changed | yes |
| `client_change_received` | client | transactional | We got your change request | yes |
| `client_change_approved` | client | transactional | Your change is approved | yes |
| `client_change_declined` | client | transactional | About your change request | yes |
| `client_job_cancelled` | client | transactional | Your CleanGuys job is cancelled | yes |
| `client_job_cancelled_by_us` | client | transactional | We had to cancel your CleanGuys job | yes |
| `client_balance_overdue` | client | transactional | Your CleanGuys invoice is past due | yes |
| `client_balance_final` | client | transactional | Second reminder: your CleanGuys invoice | yes |
| `staff_quote_accepted` | staff | staff | A quote was accepted | yes |
| `staff_quote_declined` | staff | staff | A quote was declined | yes |
| `staff_quote_expired` | staff | staff | A quote expired | yes |
| `staff_payment_received` | staff | staff | A payment came in | yes |
| `staff_payment_failed` | staff | staff | A card did not go through | yes |
| `card_payment_refused` | staff | staff | A customer cannot pay by card (Admins, at most once every 30 minutes a reference) | yes |
| `staff_approval_needed` | staff | staff | A refund waits for approval | yes |
| `staff_change_request` | staff | staff | A client asks for a change | yes |
| `staff_cancellation_received` | staff | staff | A client cancelled a job | yes |
| `staff_digest_evening` | staff | staff | Your CleanGuys evening digest: the day and what waits, by role (18:00, each person can mute it; app.job_staff_digest_evening) | yes |
| `staff_digest_week` | staff | staff | Your CleanGuys week: 7 days beside the 7 before, by role (Friday 16:00, each person can mute it; app.job_staff_digest_week) | yes |
| `staff_digest_morning` | staff | staff | Your CleanGuys morning digest | yes |
| `subcontractor_application_received` | subcontractor | transactional | We got your CleanGuys subcontractor application | yes |
| `subcontractor_onboarding` | subcontractor | transactional | You are approved: set up your CleanGuys account | yes |
| `subcontractor_application_declined` | subcontractor | transactional | About your CleanGuys subcontractor application | yes |
| `subcontractor_step` | subcontractor | transactional | A step of joining waits for the company: after 2, 5 and 10 days, or when Dispatch press Email a reminder | yes |
| `subcontractor_document_approved` | subcontractor | transactional | Your document is approved | yes |
| `subcontractor_document_rejected` | subcontractor | transactional | Your document needs another look | yes |
| `subcontractor_document_due` | subcontractor | transactional | Your document expires soon | yes |
| `subcontractor_agreement_signed` | subcontractor | transactional | Your CleanGuys subcontractor agreement is signed | yes |
| `subcontractor_paused` | subcontractor | transactional | Your CleanGuys job offers are paused | yes |
| `subcontractor_resumed` | subcontractor | transactional | Your CleanGuys job offers are back on | yes |
| `subcontractor_job_offer` | subcontractor | transactional | A new job offer | yes |
| `subcontractor_job_assigned` | subcontractor | transactional | A job is offered to you | yes |
| `subcontractor_job_confirmed` | subcontractor | transactional | The job is yours | yes |
| `subcontractor_job_removed` | subcontractor | transactional | A job was taken back | yes |
| `subcontractor_client_problem` | subcontractor | transactional | The client reports a problem while the crew is at work (app.client_problem_add) | yes |
| `subcontractor_issue_answered` | subcontractor | transactional | Dispatch answered your report | yes |
| `subcontractor_quality_flag` | subcontractor | transactional | A quality concern on your CleanGuys work | yes |
| `subcontractor_payout_approved` | subcontractor | transactional | Payout approved | yes |
| `subcontractor_payout_sent` | subcontractor | transactional | Payout sent | yes |
| `subcontractor_statement_ready` | subcontractor | transactional | Your monthly statement (Finance approved it; app.statement_approve) | yes |
| `subcontractor_site_live` | subcontractor | transactional | Your partner site is live | yes |
| `staff_ledger_statement` | staff | staff | The month in the books | yes |
| `staff_expense_waiting` | staff | staff | An expense waits for Finance (app.expense_send) | yes |
| `staff_receipts_due` | staff | staff | Send your receipts, once a month (job expense_reminder) | yes |
| `client_chat_reply` | client | transactional | A reply to your chat | yes |
| `client_lead_reply` | client | transactional | An answer to your message (an agent answers a message or a quote request from the site, or writes to the client of a job after a call, REQ-050) | yes |
| `client_tip_thanks` | client | transactional | Thanks for your tip | yes |
| `client_birthday_code` | client | marketing | On the client's birthday, their own one-use code (once a year, only with marketing consent; app.job_birthdays, daily at 09:00) | yes |
| `client_gift_card` | client | transactional | A gift card, to the person it is for, on the day the buyer chose at 9 in the morning (app.gift_send) | yes |
| `client_gift_card_bought` | client | transactional | The buyer's receipt for a gift card (app.gift_paid) | yes |
| `client_referral_earned` | client | transactional | Thank you for sending a friend: a one-use code once the friend's first job is paid (app.referral_paid) | yes |
| `holiday_greeting` | client | marketing | On the day of a holiday, 10:00 to 18:00, once per client and holiday, only with marketing consent, off by default (kit greetings, the minute tick) | yes |
| `client_season_reminder` | client | marketing | Time for a yearly service (once per service per year, only with marketing consent, off by default; app.job_season, daily at 10:00) | yes |
| `client_message_received` | client | transactional | We got your message (a message from the contact form or the chat; one a day for each address, never the words of the message; app.submit_contact) | yes |
| `client_request_declined` | client | transactional | About your quote request (Sales declines it with a reason; app.quote_request_decline) | yes |
| `client_deposit_waiting` | client | transactional | One step left to book (signed, deposit not paid after 20 hours, once; app.job_quote_followups) | yes |
| `client_job_today` | client | transactional | Your crew comes today (the morning of the visit; app.job_today_reminders) | yes |
| `client_date_proposed` | client | transactional | Can we come on another day (Dispatch asks for a new date; app.job_date_propose) | yes |
| `client_date_reminder` | client | transactional | Your new date waits for an answer (after 24 hours, once; app.job_date_watch) | yes |
| `client_date_expired` | client | transactional | The new date we asked for is closed (no answer in 72 hours; app.job_date_watch) | yes |
| `client_change_expired` | client | transactional | The day you asked for has passed (we gave no answer in time; app.job_date_watch) | yes |
| `client_book_again` | client | marketing | Ready for the next clean (60 days after a finished job, once per job, only with marketing consent and the switch for offer emails; app.job_book_again, daily at 10:20) | yes |
| `subcontractor_day_summary` | subcontractor | transactional | Your CleanGuys day in one email (17:00, only for who chose one email a day; app.job_notice_day) | yes |
| `subcontractor_week` | subcontractor | transactional | Your week with CleanGuys (Monday morning, nothing when there is nothing to say; app.job_crew_week) | yes |
| `subcontractor_terms_change` | subcontractor | transactional | A change to your terms (an Admin announces it at least 14 days ahead; app.sub_terms_announce) | yes |
| `subcontractor_terms_cancelled` | subcontractor | transactional | A terms change is off (app.sub_terms_cancel) | yes |
| `subcontractor_fee_change` | subcontractor | transactional | The fee of your CleanGuys site changed (app.wl_site_admin) | yes |
| `subcontractor_pay_terms` | subcontractor | transactional | An Admin sets the pay terms of a company and ticks "Email the company" (app.sub_terms_set) | yes |
| `subcontractor_sign_again` | subcontractor | transactional | An Admin asks the companies to sign a new version of the agreement, and the reminders before the date (app.sub_resign_ask, app.sub_resign_tick; off by default) | yes |
| `subcontractor_invite` | prospective crew company | marketing | An Admin approves one message to a company that does not work with us yet (app.outreach_approve; off by default, a cap per day, unsubscribe link) | yes |
| `staff_date_answered` | staff | staff | A client answered a new date, or the time ran out (app.date_proposal_over) | yes |
| `client_call_invite` | client | transactional | Book a call with CleanGuys (staff press Email the link; app.meeting_do) | yes |
| `client_call_booked` | client | transactional | Your call is booked, with a calendar invite (app.meeting_put) | yes |
| `client_call_moved` | client | transactional | Your call moved, by them or by staff, with the changed invite (app.meeting_put) | yes |
| `client_call_cancelled` | client | transactional | Your call is cancelled, by them or by staff, with the cancellation for the calendar (app.meeting_stop) | yes |
| `client_call_reminder` | client | transactional | We call you soon, once (app.meetings_tick) | yes |
| `subcontractor_call_invite` | crew | transactional | Book a call with CleanGuys (staff press Email the link; app.meeting_do) | yes |
| `subcontractor_call_booked` | crew | transactional | Your call is booked, with a calendar invite (app.meeting_put) | yes |
| `subcontractor_call_moved` | crew | transactional | Your call moved, by them or by staff, with the changed invite (app.meeting_put) | yes |
| `subcontractor_call_cancelled` | crew | transactional | Your call is cancelled, by them or by staff, with the cancellation for the calendar (app.meeting_stop) | yes |
| `subcontractor_call_reminder` | crew | transactional | We call you soon, once (app.meetings_tick) | yes |
| `staff_call_booked` | staff | staff | A call was booked with you, or given to you (app.meeting_tell_staff) | yes |
| `staff_call_moved` | staff | staff | A call of yours moved | yes |
| `staff_call_cancelled` | staff | staff | A call of yours is cancelled, or a colleague has it | yes |
| `staff_call_reminder` | staff | staff | A call of yours is soon | yes |
| `staff_job_calendar` | staff | staff | A job for the calendar of each Dispatch person: booked, moved or cancelled (off: Settings, Scheduling, Calendar invites for Dispatch) | yes |
| `client_problem_received` | client | transactional | We got your report on a job, also while the crew is at work (app.client_problem_add) | yes |
| `client_problem_answered` | client | transactional | Our answer to that report (app.job_issue_close) | yes |
| `client_review_request` | client | transactional | How did we do? (once, 24 h after a job is done; app.job_reviews, hourly tick) | yes |
| `subcontractor_tip` | subcontractor | transactional | A tip for your crew | yes |
| `staff_job_not_ready` | staff | staff | A job is near its start and not ready | yes |
| `staff_job_late` | staff | staff | A crew has not started | yes |
| `staff_job_here` | staff | staff | Somebody is at the door | yes |
| `staff_calendar_conflict` | staff | staff | A calendar clash | yes |
| `staff_recurring_changed` | staff | staff | A client changed repeat visits | yes |
| `subcontractor_job_moved` | subcontractor | transactional | A job moved | yes |
| `subcontractor_step_changed` | subcontractor | transactional | A job step was changed | yes |
| `subcontractor_photos_missing` | subcontractor | transactional | Photos missing | yes |
| `subcontractor_job_cancelled` | subcontractor | transactional | A job was cancelled | yes |
| `client_recurring_set` | client | transactional | Your repeat visits are set | yes |
| `subcontractor_site_paused` | subcontractor | transactional | Your partner site was paused | yes |
| `subcontractor_domain_on` | subcontractor | transactional | Your own domain is on | yes |
| `subcontractor_domain_payment_failed` | subcontractor | transactional | Your own domain payment failed | yes |
| `subcontractor_domain_ending` | subcontractor | transactional | Your own domain ends soon | yes |
| `subcontractor_domain_ended` | subcontractor | transactional | Your site is back on its free address | yes |
| `subcontractor_plan_on` | subcontractor | transactional | Pro is on for your site (the first month's receipt, or included by an Admin) | yes |
| `subcontractor_plan_receipt` | subcontractor | transactional | Pro renewed: receipt | yes |
| `subcontractor_plan_payment_failed` | subcontractor | transactional | Your Pro payment did not go through (again two days before the grace ends) | yes |
| `subcontractor_plan_ending` | subcontractor | transactional | Pro ends soon | yes |
| `subcontractor_plan_ended` | subcontractor | transactional | Your site is on the free plan | yes |
| `subcontractor_new_lead` | subcontractor | transactional | New request from your site | yes |
| `subcontractor_site_booking` | subcontractor | transactional | Booked from your site | yes |
| `staff_subcontractor_application` | staff | staff | New subcontractor application | yes |
| `staff_subcontractor_document` | staff | staff | A subcontractor document | yes |
| `staff_offer_accepted` | staff | staff | A subcontractor took a job | yes |
| `staff_offer_unfilled` | staff | staff | No subcontractor took a job | yes |
| `staff_job_issue` | staff | staff | A subcontractor reports a problem | yes |
| `staff_job_done` | staff | staff | A subcontractor finished a job | yes |
| `staff_payout_approval` | staff | staff | A payout to approve | yes |
| `staff_quality_flag` | staff | staff | A quality flag | yes |
| `staff_texts_not_sending` | staff | staff | Texts are not sending | yes |
| `staff_suspended` | staff | staff | You no longer have access to the CleanGuys portal | yes |
| `staff_inactive_warning` | staff | staff | Your CleanGuys portal access ends soon | yes |
| `staff_member_suspended` | staff | staff | A staff member was suspended | yes |
| `staff_restore_requested` | staff | staff | A staff member asks for access back | yes |
| `staff_access_restored` | staff | staff | Your CleanGuys portal access is back | yes |
| `staff_academy_nudge` | staff | staff | Your CleanGuys academy is waiting | yes |
| `staff_social_plan_ready` | staff | staff | The social plan is ready to approve | yes |
| `staff_dispute_opened` | staff | staff | A dispute was opened | yes |
| `staff_dispute_due` | staff | staff | A dispute answer is due | yes |
| `staff_fee_evidence` | staff | staff | A fee waits for its evidence | yes |
| `staff_damage_claim` | staff | staff | A damage claim to decide | yes |
| `referral_partner_invite` | client | transactional | Your referral link (a referral partner is added, or gets a new private link) | yes |
| `referral_partner_earned` | client | transactional | Referral commission earned (the client's job is done and paid; once a job) | yes |
| `crew_finder_invite` | client | transactional | Your crew company page (Sales add a crew company finder or send a new private link; app.crew_lead_tell) | yes |
| `crew_finder_earned` | client | transactional | A crew company the finder handed over became active: the flat fee is earned (app.crew_lead_sync; once a company) | yes |
| `staff_crew_lead_new` | staff | staff | A finder handed over a crew company from their page (app.crew_lead_add) | yes |
| `staff_lead_open` | staff | staff | A lead is open to you: your turn in the waves, a colleague gave it back, or your own time ran out (app.lead_tell) | yes |
| `subcontractor_referral_invite` | subcontractor | transactional | Your CleanGuys subcontractor application, filled in | yes |
| `subcontractor_damage_claim` | subcontractor | transactional | A damage claim on your CleanGuys job | yes |
| `subcontractor_fix_details` | subcontractor | transactional | Details to fix on your CleanGuys company record | yes |
| `client_fix_details` | client | transactional | Staff send a client with a job coming the details to check (data checks, once a day at most) | yes (db/migrations/0088_data_checks_clients.sql) |
| `admin_digest` | admin | staff | Your CleanGuys daily summary | yes |
| `document_to_sign` | account | transactional | Staff send a document to be signed: each signer gets a private link | yes |
| `document_reminder` | account | transactional | Staff remind a signer (once a day at most) | yes |
| `document_signed` | account | transactional | Everyone has signed and the signed PDF is ready | yes |
| `document_withdrawn` | account | transactional | Staff withdraw a document that somebody had signed: sent to the people who signed | yes |
| `staff_document_signed` | staff | staff | Everyone has signed and the signed PDF is ready: sent to the staff member who made it | yes |
| `staff_company_document_due` | staff | staff | A company document ends in 30, 7 or 0 days (Admin) | yes |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |

## Gaps against the CarmaCars standard

- Done (Dec 25): phone alerts, and the map of what every event shows on a phone (map.json)
- Done (Jan 1): bounces and complaints from Amazon SES reach us (`api/webhooks/ses`), stop email to the address and open a To do
- Open: staff have no phone alerts (email and the Alerts list only)
- Checked in code: the review request exists (`client_review_request`, 0066) next to `client_tip_thanks`. A message from the website is answered by `client_message_received` (0219); chat hand-over alerts exist (0067).
- Verified: Every brand vendors kit 0.2.1 (cleanguys 0.1.7). Kit 0.3.0 (almash packages/kit, SES for every category, no Resend) is not in any brand. PiggyBank still sends marketing through Resend only (piggybank/src/integrations/mail/index.ts:17). Fix: re-vendor 0.3.0 and apply sql/upgrade-email-ses-only.sql.tmpl per brand.
- Verified: Texts leave through the hub gateway on the shared line in six brands (AdRunners, BuyBack, CleanGuys, Boook, Ajar, Zillions). TokenRocket and PiggyBank have no text queue. The shared Quo/Twilio line itself is REQ-065, not started: it needs the Quo key and a Twilio account from the owner, so texts cannot reach phones yet.
- Verified: No brand has the CarmaCars staff alert rule table (who, tier, topic, enabled) or per-role routing; staff mail goes to a generic staff list.
- Verified: Investor portal emails (sign_in, invite, document_updated, kit investor/email.ts) are sent in every brand but are in no brand catalogue, so no registry lists them.
- Done (Dec 20): `npm run check:registry` (kit 0.42.0 `almash-check-notification-registry`) fails the build when a catalogue email has no row here (REQ-030); `db/tests/99_notification_matrix.sql` fails when a catalogued event has no audience or channel, or a code the database queues is not catalogued (REQ-035).
