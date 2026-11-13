# 0019 Server role access

Release: R1.

**What.** The service role has no BYPASSRLS on the Almash server. App tables are reached only through `public.server` and `public.door` (direct table grants from 0018 are taken back); each existing portal table gets one policy for the service role so the existing admin, client and crew screens keep reading through REST.

**Source.** New (server setup). Not in the CarmaCars inventory.

**Tests.** `db/tests/01_rls.sql` (server role reads portal tables by policy, cannot read app tables, cannot bypass RLS).

**Guide.** `docs/guides/staff-portal.md`.
