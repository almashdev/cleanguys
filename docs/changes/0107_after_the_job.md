# 0107 After the job (REQ-068, A5)

- Book again: one tap on a finished job sends a request with the same service, address and work. A second tap within a day gives the same request.
- Report a problem: within 14 days (a setting), with photos. It is an `app.job_issue` from the client, answered on Problems on jobs. An open one holds the crew's payout, as before. Damage opens a damage claim reported by the client.
- Come back and make it right: Dispatch books a free visit from the problem. It is a job with `redo_of` and no price; a charge or an invoice on it is refused; no review and no tip is asked; the problem closes when the visit is done.
- Documents: `/account/documents` lists signed agreements, quotes, invoices and receipts, each with a PDF. The HST number is a new setting, printed when it is filled in.

Test: db/tests/37_after_the_job.sql, tests/e2e/client-more.spec.ts.

Schema marker 0107.

## For clients
- Book a finished job again in one tap.
- Report a problem with photos after a job, and see our answer.
- Find every agreement, quote, invoice and receipt in one place.

## For staff
- Dispatch: client reports are on Problems on jobs, where you can book a free visit to make it right.
