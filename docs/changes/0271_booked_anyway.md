# 0271 booked anyway

**Was there (0044, 0162).** Only jobs that are scheduled, assigned, on the way or in progress block a crew. Travel time counts on both sides. A cancelled job lets go at once. A refusal names the job in the way and offers the nearest times.

**New.**
- **Book anyway** needs a reason of five letters or more. It stays on the job (`clash_reason`, `clash_by`), in the audit log (`job.booked_anyway`, with what was in the way) and in the alert to Dispatch. A later booking with nothing in the way clears it.
- The same rule for a new date a client asked for, a visit that makes a job right and a crew set on the older Admin page. That page has no reason box, so it refuses.
- A full day names its jobs.
- Two bookings of one crew at the same moment wait for each other (`app.crew_lock`), so both cannot pass the check.
- The setting for travel time is now called **Buffer between jobs (minutes)**. Default 30, as before.

**Roles.** Dispatch and Admin book over a clash. Sales and Finance cannot. **Tests.** `99_ops_booked_anyway.sql`. **Schema marker** 0271.
