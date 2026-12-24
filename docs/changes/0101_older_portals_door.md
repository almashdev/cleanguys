# 0101: The older portals read and write through the door

/admin (dashboard, jobs, customers, invoices, money, crews, services) and /fleet read the tables through the REST service, which no local or CI run has, so no test ever opened them. They now use `public.door` (Admin) and `public.server` (crews), like every newer page. The website and the native app share the same functions.

- Admin: `admin_read:desk` (one page's data) and `admin_do:desk_job_save`, `desk_job_message`, `desk_invoice_void`, `desk_fleet_fee`.
- Crews: `fleet_web` runs the app's `app.fleet_app` for the confirmed email the website's sign-in proved. An app call can never name an email; a web call can never carry a session.
- `app.sub_job_finish` holds what happens when a job is finished (the payout, the Finance to-do, the Dispatch notice); both crew portals and the Admin page call it.

Rules that are new or were not enforced:

- An Admin cannot set a job to invoiced, paid or cancelled by hand: the invoice, the payment and the cancellation do that. The crew of a job a company has accepted is moved in the staff portal.
- A suspended company is turned back on only when its onboarding is complete (the staff portal's rule), and a suspension needs a reason.
- An unpaid invoice can be cancelled. "Mark paid" is gone: it always refused, without saying so.
- "Received" counts payments less refunds and tips, not only paid invoices.
- A company that is suspended or declined has no crew portal.

Faults fixed:

- A job finished in the older crew portal opened no payout for Finance.
- A job in the state "scheduled" could not be started there.
- Services and areas saved there never matched a job offer (`window_cleaning` against `window-cleaning`). Saved lists are corrected here.
- /admin/services edited a list nothing reads; it now edits the services on the website.

Test: `db/tests/36_older_portals.sql`, `tests/e2e/portals.spec.ts`. Rollback: none needed.
