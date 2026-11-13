# 0017 Foreign key indexes

Release: R1.

**What.** Nine indexes on the telephony tables so every foreign key has one.

**Source.** From CarmaCars `2252_r36b_fk_indexes`.

**Tests.** `db/tests/01_rls.sql` (every foreign key has an index).

**Guide.** `docs/guides/staff-portal.md`.
