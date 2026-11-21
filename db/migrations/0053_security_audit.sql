-- The security audit against the 20-point checklist (docs/almash-port/security-checklist-reel.md,
-- docs/security/audit-2026-11.md). The fixes that live in the database:
--   12. The one view (app.ledger_parties) runs with the rights of whoever reads it (security_invoker), so it can never
--       show a row that its reader's own rights would hide. A DB test keeps every later view the same.
--   Private files: the bucket for crew photos, logos, signed documents and insurance papers is private, made here (the
--       code only ever hands out ten-minute signed links); before, it existed only if someone made it by hand.

alter view app.ledger_parties set (security_invoker = true);

-- the private bucket of the sign-in service's storage: made private, and set private again if anyone opened it
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('cleanguys-private', 'cleanguys-private', false)
      on conflict (id) do update set public = false;
  end if;
exception when insufficient_privilege then
  raise warning 'storage.buckets is not writable by the migration role: make the bucket cleanguys-private private by hand (docs/security/audit-2026-11.md).';
end $$;

update app.schema_marker set version = 53, applied_at = now();
