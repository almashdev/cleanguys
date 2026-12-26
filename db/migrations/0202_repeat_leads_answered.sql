-- 0202 A repeated message is answered when the first one is already closed (REQ-001, REQ-050)
--   1. A second message from the same person was read only while the first one waited. When the first was answered, lost or marked as spam, nobody saw the second. It is now work of its own, the oldest first.
--   2. One answer counts for every message the person sent before it, whichever of them was answered.
-- A lead that a salesperson has taken stays with that person, with its repeats.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzz_repeat_leads.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$and l.duplicate_of is null and l.form$o$, $n$and (l.duplicate_of is null or l.status = 'new'
             and exists (select 1 from app.lead o where o.id = l.duplicate_of and o.owner_id is null and o.status <> 'new')
             and not exists (select 1 from app.lead e where e.duplicate_of = l.duplicate_of and e.merged_into is null and e.status = 'new' and (e.created_at, e.id) < (l.created_at, l.id))) and l.form$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$from app.lead d where d.duplicate_of = l.id and$o$, $n$from app.lead d where d.duplicate_of in (l.id, l.duplicate_of) and d.id <> l.id and$n$);

create or replace function app.lead_repeats_answered() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.lead d set status = 'contacted', last_contact_at = new.last_contact_at, updated_at = now()
   where d.duplicate_of in (new.id, new.duplicate_of) and d.id <> new.id and d.merged_into is null and d.owner_id is null and d.status = 'new' and d.created_at < new.last_contact_at;
  return null;
end $$;

update app.schema_marker set version = 202, applied_at = now();
