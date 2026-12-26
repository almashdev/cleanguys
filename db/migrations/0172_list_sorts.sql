-- 0172 REQ-112: each person's sort of each staff list. The first part is @almash/kit sql/list-sorts.sql.tmpl as it is; the site reaches
-- both functions through public.server (list_sorts, list_sort_save) with the id of the signed-in person. Test: db/tests/99_zzz_list_sorts.sql.
-- The sort each person chose for each list (kit list, REQ-112; reference platform REQ-1336). Apply after platform.sql.tmpl.
-- No placeholders. p_person is the id of the signed-in person, which the server reads from the session, never from the browser.
create table app.list_sort (
  person text not null check (char_length(person) between 1 and 80),
  list   text not null check (list ~ '^[a-z0-9-]{2,60}$'),
  sort   text not null check (sort in ('newest', 'oldest', 'az', 'usual')),
  at     timestamptz not null default now(),
  primary key (person, list)
);
alter table app.list_sort enable row level security;
revoke all on app.list_sort from public, anon, authenticated, service_role;
grant select on app.list_sort to service_role;

create function app.list_sorts(p_person text) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_object_agg(list, sort), '{}'::jsonb) from app.list_sort where person = p_person $$;

-- At most 300 lists a person: a new one past that takes the place of the oldest.
create function app.list_sort_save(p_person text, p_list text, p_sort text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.list_sort (person, list, sort) values (p_person, p_list, p_sort)
    on conflict (person, list) do update set sort = excluded.sort, at = now();
  delete from app.list_sort where person = p_person and list in
    (select list from app.list_sort where person = p_person order by at desc, list offset 300);
end $$;

revoke all on function app.list_sorts(text), app.list_sort_save(text, text, text) from public, anon, authenticated;
grant execute on function app.list_sorts(text), app.list_sort_save(text, text, text) to service_role;

-- This site calls a function of schema app only through its entries (db/tests/01_rls.sql, 02_security.sql).
revoke select on app.list_sort from service_role;
revoke execute on function app.list_sorts(text), app.list_sort_save(text, text, text) from service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'push_register' then return app.push_register(p);$old$, $new$    when 'push_register' then return app.push_register(p);
    when 'list_sorts' then return app.list_sorts(p ->> 'staff');
    when 'list_sort_save' then perform app.list_sort_save(p ->> 'staff', p ->> 'list', p ->> 'sort'); return jsonb_build_object('ok', true);$new$);

update app.schema_marker set version = 172, applied_at = now();
