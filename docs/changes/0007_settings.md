# 0007 Settings

Release: R1.

**What.** `app.settings` with typed readers, `app.setting_set` (Admin, audited with old and new value) and `app.site_facts` (public rows only). Seeded with CleanGuys values: business facts, email, lead timing, limits, visitor scoring, search gate, privacy, review links.

**Source.** Pattern from CarmaCars `0001_foundation` and `0014_reference_data` (program settings). No CarmaCars value copied.

**Tests.** `db/tests/11_leads_door.sql` (set, audit, public facts).

**Guide.** `docs/guides/staff-portal.md` and `docs/guides/admin.md`.
