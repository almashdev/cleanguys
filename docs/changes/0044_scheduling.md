# 0044 Scheduling and the crew day

Release: R3 part 2. Migration `db/migrations/0044_scheduling.sql`, DB test `db/tests/24_scheduling.sql`, e2e `tests/e2e/schedule.spec.ts`.

**What.**
- Crew calendar per subcontractor company: working hours per weekday (`app.crew_hours`; the standard hours setting until it saves its own), teams working at once (`cleanguys_fleets.teams`), time off (`app.crew_time_off`).
- `app.crew_conflict` says why a company is not free for a window (time off, a day off, outside hours, a full day, busy with another job plus travel time on both sides); `app.crew_next_free` finds the next free half-hour slot within two weeks. From CarmaCars 2792.
- Dispatch: `app.job_schedule` refuses a company that is not free unless **Book anyway**; it tells the new company (confirmed), the old one (taken back) and the same one (moved). `app.job_clash_watch` alerts Dispatch (urgent) on any clash however it came about; time off on a booked day does too. The week board `/staff/schedule` (`app.sched_board`, Dispatch, Sales, Finance read) and **Who is free** on each job (`app.sched_free`).
- First-come offers go only to free companies; a company cannot accept a job its calendar has no room for.
- Reschedule and cancel rules: the client moves a job online up to `reschedule_max` (2) times and not inside `reschedule_min_hours` (24); an approved move and a cancellation tell the company (`subcontractor_job_moved`, `subcontractor_job_cancelled`, urgent text).
- Recurring cleans (new for CleanGuys, modelled on CarmaCars 0015 and the reminders engine): `app.job_series` from a job (every N weeks, an optional last date); the hourly tick `app.job_recurring` makes each visit `recurring_lead_days` (14) ahead, once per date (a unique index), with the usual company when free, else a To-do; it ends after the last date. Clients pause, resume or stop from their account (`app.client_series_set`; Dispatch alerted).
- Crew day: clock in and out per job with the phone's place when given (`app.sub_clock`, the old portal's time entries with one open clock per job; open clocks close after 12 hours), notes both ways (`app.job_note`), hours on the job page and the pay view.
- Fix: paying an invoice failed since 0038 (an ambiguous `j` in `app.invoice_pay_begin`); the join is renamed. No test had paid an invoice; the tips suite now does.

**Settings** (section scheduling): `sched_default_hours` Mon to Fri 08:00 to 18:00, Sat 08:00 to 16:00, Sun off; `sched_travel_minutes` 30; `sched_job_minutes` 120; `sched_jobs_per_team_day` 4; `recurring_on` true; `recurring_lead_days` 14; `reschedule_min_hours` 24; `reschedule_max` 2.

**Emails** `staff_calendar_conflict`, `staff_recurring_changed`, `subcontractor_job_moved`, `subcontractor_job_cancelled` (urgent), `client_recurring_set`. **Schema marker** 0044.
