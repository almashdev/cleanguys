# 0151: the widget says what is late, and shows what the person picks (REQ-120)

- The widget carries a small mark for the one thing that needs somebody: a late job for a crew, Dispatch and Admins, an open job offer for a crew, a quote to answer for a client.
- On an iPhone a person holds the widget, taps Edit Widget and picks what it shows. A crew picks Next job, This week or Offers waiting. Staff pick from the lists their role works: jobs today, waiting quotes, jobs with no crew, payouts to approve.
- A job is late when its arrival time is over and nobody has set off.
- Works with an app built from kit 0.71.0 or later. An older app shows the widget as before.

Migration: db/migrations/0151_glance_choices.sql
Test: db/tests/99_glance.sql, src/features/mobile/glance-view.test.ts. Rollback: none needed.
