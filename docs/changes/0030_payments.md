# 0030 Payments ledger and pay links (kit template)

Release: R2. Migration `db/migrations/0030_payments.sql`. Kit 0.1.7 `sql/payments.sql.tmpl` as it is: the payment ledger (charges, refunds, manual payments, disputes), pay links that keep only the token's SHA-256, manual payment limits per role, unlinked processor payments, Connect payouts for later crew pay. The template's service role grants are taken back at the end: CleanGuys reaches these functions only through `public.server` and `public.door` (0034), so the pinned callable list in `db/tests/02_security.sql` is unchanged.

**Schema marker** 0030.
