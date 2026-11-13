# 0016 The door and the server entry

Release: R1.

**What.** `public.door` (staff: person, second factor, role, audit, allow-list) and `public.server` (the site itself: allow-list) are the only two functions the service role may call. Role checks per name: leads and visitors for Sales and Admin; settings, audit, logs for Admin.

**Source.** From CarmaCars `0825_r34p_door`, `1309_r35a_door`, `0012_security`. Roles adapted: Admin, Sales, Dispatch, Finance.

**Tests.** `db/tests/02_security.sql` (pinned callable list), `11_leads_door.sql`.

**Guide.** `docs/guides/staff-portal.md` and `docs/guides/admin.md`.
