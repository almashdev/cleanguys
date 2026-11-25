# 0057: the card processor seam

From the reference platform hotfix 3650 and release 50 (3650, 3710). `PAYMENTS_PROVIDER` picks helcim, stripe, off or fake; a processor with a key missing is off and the pay page shows the Interac e-Transfer steps instead of a card form. Adds the Helcim store (the kit's `sql/helcim.sql.tmpl`), its calls on `public.server` and the e-Transfer email the steps show (Settings, public). Details: `docs/almash-port/carmacars-port-log.md` (2026-11-24 port).
