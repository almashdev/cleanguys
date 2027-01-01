-- 0209 An agent that checked a To do nobody has writes what it found on that To do, instead of opening a second To do about it (REQ-145 of the
-- platform). One look at each To do is enough. Only the daily check of a To do changes: every other hand back still opens its own.
-- Test: 69_agent_guards.sql.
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

select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, $o$  if p_item.source = 'todo' then return; end if;
$o$, $n$  if p_item.source = 'todo' then return; end if;
  if p_item.source = 'routine' and v_kind = 'todo' then
    update app.todo t set detail = left(concat_ws(E'\n', 'What the agent found: ' || left(nullif(btrim(p_item.outcome), ''), greatest(1970 - coalesce(length(t.detail), 0), 200)), t.detail), 2000)
     where t.id::text = v_id and t.done_at is null and p_item.status <> 'failed';
    if found then perform app.live_bump(array['todos']); end if;
    return;
  end if;
$n$);
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$and i.created_at >= (t.today - case when p_role = 'dispatch' then 0 else 2 end)::timestamp at time zone 'America/Toronto')) y$o$,
  $n$and (x.ref like 'todo:%' and i.status <> 'failed' or i.created_at >= (t.today - case when p_role = 'dispatch' then 0 else 2 end)::timestamp at time zone 'America/Toronto'))) y$n$);

-- the second To dos that are open today: what the agent found goes to the To do they are about
update app.todo t set detail = left(concat_ws(E'\n', 'What the agent found: ' || left(nullif(btrim(d.detail), ''), greatest(1970 - coalesce(length(t.detail), 0), 200)), t.detail), 2000)
  from app.todo d where d.done_at is null and d.source like 'agent\_handback:%:todo:%' and t.id::text = split_part(d.source, ':', 4) and t.done_at is null;
update app.todo set done_at = now() where done_at is null and source like 'agent\_handback:%:todo:%';

update app.schema_marker set version = 209, applied_at = now();
