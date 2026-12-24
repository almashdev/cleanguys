# 0112: settings keep their type (REQ-068)

- **Fault.** Saving a list setting on the Settings page (the tip choices, the days of the balance reminders and others) stored it as plain text, so the site read the wrong kind of value.
- **Fix.** `app.setting_set` turns what was typed into the type the setting already has: a list, a table, a number, yes or no. What cannot be read is refused in plain words and nothing changes. Lists that were stored as text are repaired.
- **Limits.** The three plan numbers (price, free services, days of grace) have a smallest and a largest value.

Migration: db/migrations/0112_setting_types.sql
Test: db/tests/99_setting_types.sql, src/features/admin/setting-text.test.ts. Rollback: none needed.

## For staff
- Settings: a list is written with commas, for example 10, 15, 20.
