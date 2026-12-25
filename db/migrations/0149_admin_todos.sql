-- 0149 To dos about bug reports, crashes, self-healing and AI spend show to Admins, and to the person an Admin gives one to
-- (REQ-116). Part 1 is the kit's todo-admin.sql.tmpl (0.70.4). Part 2 applies it to the list and the two counts staff see.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.todo_admin_role() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  new.role := 'admin';
  return new;
end $$;
revoke all on function app.todo_admin_role() from public, anon, authenticated, service_role;
create trigger todo_admin_role before insert on app.todo for each row
  when (new.role is null and split_part(new.source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social'))
  execute function app.todo_admin_role();
update app.todo set role = 'admin'
  where role is null and split_part(source, ':', 1) in ('bug', 'crash', 'heal', 'heal_breaker', 'ai_spend_alert', 'ai_spend_stop', 'social');

-- An Admin To do shows to Admins and to the person one of them gave it to. With no signed-in person it stays hidden.
create function app.todo_seen(p_role text, p_person uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_role is distinct from 'admin' or exists (select 1 from app.staff s
    where s.id = nullif(current_setting('app.staff_id', true), '')::uuid and s.active and (s.role = 'admin' or s.owner or s.id = p_person)) $$;
revoke all on function app.todo_seen(text, uuid) from public, anon, authenticated;
grant execute on function app.todo_seen(text, uuid) to service_role;

select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$from app.todo t
           where ($o$, $n$from app.todo t
           where app.todo_seen(t.role, t.assignee) and ($n$);
select pg_temp.patch_fn('app.overview(jsonb)'::regprocedure, $o$from app.todo where done_at is null and due_at < now())$o$, $n$from app.todo where app.todo_seen(role, assignee) and done_at is null and due_at < now()),
    'open_todos', (select count(*) from app.todo where app.todo_seen(role, assignee) and done_at is null)$n$);
select pg_temp.patch_fn('app.live_now(jsonb)'::regprocedure, $o$from app.todo where done_at is null)$o$, $n$from app.todo where app.todo_seen(role, assignee) and done_at is null)$n$);
revoke all on function app.todo_seen(text, uuid) from service_role;

update app.schema_marker set version = 149, applied_at = now();
