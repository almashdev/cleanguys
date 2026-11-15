# 0034 R2 entries on the door and the server

Release: R2. Migration `db/migrations/0034_r2_entries.sql`. The R2 staff actions on `public.door`, each with its role (Sales: quotes; Dispatch: jobs, changes, cancellations, invoices, charges; Finance: payments, refunds, approvals, invoices, charges; Admin: promo codes and everything), and the site's calls on `public.server`, including the kit payment and signature flows by `kit_*` names. Every function stays off the browser roles and the service role.

**Schema marker** 0034.
