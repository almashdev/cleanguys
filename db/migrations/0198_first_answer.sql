-- 0198 Every message gets its first answer, however old (REQ-001, REQ-050)
--   1. The agents looked back 14 days. A message from before they were switched on was older than that, so nobody took it. They look back 60.
--   2. The agent reads what the same person wrote again, and says sorry after a long wait. Its answer counts for the repeats too.
--   3. "A message waited without a reply" stayed open after the reply.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzz_first_answer.sql.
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

-- 1 and 2. What waits for Sales
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$now() - interval '14 days' as old)$o$, $n$now() - interval '60 days' as old)$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$|| '. Answer with lead_reply.', 2$o$, $n$|| '. Answer with lead_reply.'
           || case when l.created_at < now() - interval '2 days' then ' They have waited since ' || to_char(l.created_at at time zone 'America/Toronto', 'FMMonth FMDD') || ': say sorry for the late answer first.' else '' end
           || coalesce(' The same person wrote again, answer it all in one email: ' || (select string_agg(to_char(d.created_at at time zone 'America/Toronto', 'FMMonth FMDD') || ': ' || left(coalesce(d.message, 'no words'), 600), ' / ' order by d.created_at)
                from app.lead d where d.duplicate_of = l.id and d.merged_into is null and d.status = 'new'), ''), 2$n$);
-- one answer is the answer to every message the person sent before it
create function app.lead_repeats_answered() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.lead d set status = 'contacted', last_contact_at = new.last_contact_at, updated_at = now() where d.duplicate_of = new.id and d.merged_into is null and d.owner_id is null and d.status = 'new' and d.created_at < new.last_contact_at;
  return null;
end $$;
revoke execute on function app.lead_repeats_answered() from public, anon, authenticated, service_role;
create trigger lead_repeats_answered after update of last_contact_at on app.lead for each row when (new.last_contact_at is distinct from old.last_contact_at and new.last_contact_at is not null) execute function app.lead_repeats_answered();

-- 3. The To do closes with the reply
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, $o$  return n;$o$, $n$  update app.todo t set done_at = now(), closed_by = 'rule' where t.done_at is null and t.source like 'reply\_unanswered:%'
     and not exists (select 1 from app.reply_unanswered(p_now) u where t.source = 'reply_unanswered:' || u.channel || ':' || u.ref);
  return n;$n$);

update app.schema_marker set version = 198, applied_at = now();
