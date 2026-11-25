# Guide me coverage

Guide me (kit `guide-me`, migration `0059_bug_reports_guide_me.sql`) is in the staff header for every role and in the client account. Step files are `src/features/guide-me/flows/*.json`; `src/features/guide-me/flows.test.ts` checks each one with the kit's `checkFlows` (every `data-guide` name it points at is on a live screen). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and drop-off with `app.guide_me_report`.

| Who | Workflow | Step file |
|---|---|---|
| Admin, Sales | Price and send a quote | `cg-send-quote.json` |
| Admin, Dispatch, Sales | Schedule a job | `cg-schedule-job.json` |
| Every staff role | Report a bug | `cg-report-bug.json` |
| Admin | Triage a bug report | `cg-triage-bug.json` |
| Client | Ask for a quote | `cg-client-request.json` |
| Client | Check on your job | `cg-client-job.json` |

Not covered yet: the subcontractor crew portal (job offers, checklists, photos) and Finance's payments pages; they need their `data-guide` anchors next.
