# 0011 Leads and quote requests

Release: R1.

**What.** Lead fields (service, area, in service area, consent, owner), notes, quote requests with numbers `CG-Q-n` and a private view token, the status flow table (lead, quote, job) with history, To-dos that close themselves, `app.submit_quote_request` and `app.submit_contact` (rate limit, one lead per person per form per day, follow-up To-do due in the hour, client and staff emails, alerts, activity, live bump), staff reads and actions, the waiting-request job.

**Source.** From CarmaCars `0016`/`0019` (request to book, here with no dates engine), `0011_status_flows`, `0090_contact_capture`, `0950`, `1152`, `1153`, `0020`/`0235`, `0850`.

**Tests.** `db/tests/10_quote_requests.sql`, `11_leads_door.sql`.

**Guide.** `docs/guides/staff-portal.md`.
