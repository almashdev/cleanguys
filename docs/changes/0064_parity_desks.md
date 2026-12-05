# 0064: staff desks and public pages from the CarmaCars parity pass (REQ-068)

Owner (Dec 5): "Make sure every Almash build is just as nice if not nicer than the CarmaCars build in terms of features and processes and flows and interactive aspects and layout and pages and search-ability" and "There's a lot of gaps, not just that. Fill them". Gap rows: `docs/almash-port/parity-gaps.md`.

## What it adds
- **Unanswered** (`/staff/unanswered`): new leads and customer texts with no reply, oldest first; a lead past `quote_followup_minutes` is late. Sales, Dispatch, Admin.
- **Messages** (`/staff/messages`): every text thread, newest first, with the open thread beside the list. Reads and links to the shared line; sending stays in the hub (no phone key here).
- **Live** (`/staff/live`): visitors now, waiting leads and texts, open To dos and alerts, jobs today and in progress, crews clocked in, open problems. Refreshes by itself (the staff layout's live topics).
- **Numbers** (`/staff/kpis`): leads, quotes, accept rate, jobs, work value, paid, tips, problems, top services for 7, 30 or 90 days. Finance, Sales, Admin.
- **Search** (`/staff/search`): leads, jobs, quotes, clients, crew companies by name, email, phone digits or number.
- **Problems on jobs** (`/staff/incidents`): the crew's job problems (`app.job_issue`), open first, with the existing Send answer action. Dispatch, Admin.
- **How it works** (`/how-it-works`, HowTo JSON-LD) and **Cancellation policy** (`/cancellation-policy`, numbers read live from the settings the database applies, `public.server('cancel_policy')`).

## Security
New functions are `security definer` with `search_path = pg_catalog, pg_temp`, revoked from public, anon and authenticated, reached only through `app.door` (role-checked) or `public.server`. No new table. Search and Messages show phone numbers and emails to staff roles that already read them on Leads and Jobs.

## Not here
Notifications, guide and rewards in the client account, the review page, referral desk, check-ins, company documents and gift cards: see parity-gaps.md.
