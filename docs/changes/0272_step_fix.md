# 0272 put a job step right

**What.** Dispatch and Admin set, take back or backdate a step of the crew (on the way, started, done) on the job page and in the app, with a reason.

**Rules.**
- Nobody is told unless the box is ticked. Then the crew is told (`subcontractor_step_changed`), and the client only for a step that is news. A job marked done quietly sends no review request and no photo reminder.
- Steps stay in order. No time in the future, none before the job was made. Dispatch go back `step_backdate_days` (30) days, an Admin further.
- Money: an approved or sent crew payout stops taking back done. A payout nobody decided is removed and worked out again. A held one stays held. An invoiced or paid job keeps its steps. Client payments are never touched.
- The history keeps both times: when it happened and when it was written down. A dispute file shows both.
- The older Admin page no longer changes a crew's step; it sends the Admin to the job.
- `job_unfinished_watch`: from `job_unfinished_hour` (20) on, a job still on the way or started is one To do for Dispatch.

**Tests.** `99_ops_step_fix.sql`, `36_older_portals.sql`, `steps.test.ts`. **Schema marker** 0272.
