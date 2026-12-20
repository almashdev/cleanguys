# 0088: Data checks for clients, the kit pop-up and the notification checks (REQ-029, REQ-030, REQ-035)

**Data checks.** The registry, the checks and the pop-up exist since 0050. Staff could email a subcontractor company what to fix, not a client: `/staff/data-checks` now has **Email the client what to fix** for a client with a job coming (Dispatch, Finance, Admin; `client_fix_details`, once a day at most, a closed warning comes back at once). The door case `staff_do:data_check_remind` takes `subject: 'client'` and calls `app.data_check_remind_client`. `app.data_check_unwired()` (kit template) lists a registry row with no check function. The pop-up is now the kit's (`@almash/kit/data-checks/popup`, kit 0.42.0), so every brand shows the same one.

**Notifications.** `client_fix_details` is in the catalogue and in `docs/notifications/registry.md`. The combined check runs `almash-check-notification-registry` (step 4b): a catalogue email with no registry row fails the build. `db/tests/99_notification_matrix.sql` fails when a catalogued event has no audience or channel, when a code the database queues (`app.notify`, `app.notify_staff`, `app.sub_tell`) is not catalogued, or when a data check row has no function.

Tests: `db/tests/99_data_check_clients.sql`, `db/tests/99_notification_matrix.sql`; `db/tests/12_notifications.sql` counts 106 emails. Schema marker 0088.
