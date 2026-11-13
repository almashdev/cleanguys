# 0008 Existing portal tables

Release: R1.

**What.** The eleven `cleanguys_*` tables the existing client portal, crew portal and admin screens use, with their policies, plus Stripe event ids. Changes from the old files: photos and logos carry a private storage key, every foreign key has an index, grants are explicit.

**Source.** Imported from the old site (`001_core_tables`, `002_rls_policies`, `003_indexes`).

**Tests.** `db/tests/01_rls.sql` (a client sees own jobs only, a crew its assigned jobs only, no photo on another crew job).

**Guide.** `docs/guides/staff-portal.md`.
