# 0063: site errors, self-healing and the Admin's quiet inbox

Ported from CarmaCars release 50 (`4701_r50_site_errors`, `4800_r50_self_heal`, `4801_r50_self_heal_guides`, `5051_r50_admin_email_quiet`, `5052_r50_crash_todo_groups`, `5063_r50_admin_now_cap`) through the kit 0.2.0 templates `sql/site-errors.sql.tmpl`, `sql/self-heal.sql.tmpl` and `sql/admin-email-quiet.sql.tmpl` (vendored, `packages/kit/VENDORED_FROM`). Owner rule (Nov 25): the site fixes its own problems from a database of fixes, not Claude on a schedule; the Admin's inbox is not spammed.

## What it does

- **Site errors**: the server's own request errors (`src/instrumentation.ts`, Next's onRequestError, kit `serverErrorRow`; not-found and redirect signals left out) and real browser crashes (kit `clientErrorKind` = crash, from `/api/client-error`) are kept 30 days in `app.site_error`, at most 300 an hour. Each error signature (addresses, paths and numbers taken out, a React code like #418 kept) has one open To do, "Website crash (N times on P pages): ...", at priority 2 so it never emails anyone. It closes by itself after 24 hours with no new report (`crash_sweep`, hourly).
- **Self-healing**: every minute the tick reports each job's result (`app.heal_tick_report`), runs again once a job a fix asked for, then runs the engine (`app.job_heal`). The engine sees failing jobs, emails failing on a passing error or an hour past due, error spikes (12 on a page in 15 minutes), errors right after a deploy, Google's 5xx pages and what the heal agent on the server reports. It picks the fix with the best record from the library (16 seeded), runs it, checks after the wait, and counts the result. A fix failing 4 times in a row switches itself off with one alert. What nothing fixes is escalated once: one urgent alert to each Admin, one top To do and one bug report with the evidence (as the first Admin). Money (payments, payouts, refunds, invoices, ledger, tips) is never fixed automatically: it is escalated at once. Server fixes (restart the website or Caddy, renew certificates, free disk space, end idle connections, go back to the previous build) are queued for `almash heal` on the Almash server, which may call two functions and nothing else (role `heal_agent`).
- **Admin > Self-healing** (`/admin/self-healing`, in the Admin menu): what needs you (what was tried, Resolve with a line, Save as fix), what is being fixed, what was fixed this week, the fix library (Switch off, Switch on) and the server's last report. Admins only: no staff role sees site health.
- **The Admin's quiet inbox**: a staff email to an Admin goes at once only for the kinds set to "at once" (a dispute and its deadline, a card that did not go through, a refund waiting for approval, texts not sending), at most 3 an hour per Admin; the rest is one line in a daily email at 07:00 Toronto ("CleanGuys daily summary", this business's email layout), one a day, with repeats counted. Security codes, legal notices, pay and receipts always go at once. Each Admin chooses at once, daily email or off per kind under Admin > Settings, **Emails to you**. Mail to customers, partners and other staff is unchanged. Everything still shows in the bell.

## Not ported, and why

- CarmaCars' Search Console 404 redirects to the closest car page and the calendar feed resync: no such pages or feeds here.
- The site_errors, site_health and search_console_issues connector tools: this build has no Admin connector.
- A feature switch per page: CarmaCars did not build one either (a database read on every request).

## Security

New tables in `app` with row-level security and no browser or server-role grant; every function `security definer` with a fixed `search_path` ending in `pg_temp`, reached by the site only through public.server (kit_ names); the gate is a plain trigger that calls a definer function; every change in `app.audit_log`.

## Tests

`db/tests/62_self_heal.sql` (the wiring here), the kit's `sql/tests/16_site_errors.sql`, `17_self_heal.sql` and `18_admin_email_quiet.sql`, and `packages/kit/src/heal/heal.test.ts`, `client-error/server.test.ts`, `email/admin-digest.test.ts`.

## Guides

Admin guide: **Self-healing** and **Emails to you** (docs/guides/admin.md).
