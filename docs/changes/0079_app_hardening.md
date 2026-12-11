# 0079: Native app hardening (REQ-094)

New setting `app_attest_required` (section security, on by default). While it is on, every signed-out write of the native app (quote, contact, subcontractor application, partner quote request, the client quote form, sign-up, password reset, the email sign-in links and the crew, fleet and investor sign-in codes) needs a device check: Apple App Attest on iPhone or Google Play Integrity on Android, verified by `src/server/attest.ts`, on top of the rate limits. `public.server` gains `app_attest_policy` (any error counts as required). A production server without the provider keys refuses those forms until the keys are set or an Admin turns the setting off.

`fee_evidence_attach` answers a check-only call (`check_only: 'true'`): the door checks the role, the fee or claim and returns its job id before the app or the site stores any photo, and the photos go under the job the database names.

Genuinely new (no CarmaCars source): the CarmaCars app was a web shell with the site's own bot check.
