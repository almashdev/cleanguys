-- 0088: Data checks for clients and the kit check (REQ-029, REQ-035; kit 0.42.0 data-checks). The registry and the pop-up
-- exist since 0050; staff could email a subcontractor company what to fix, not a client. Now the reminder button works for
-- a client with a job coming too (client_fix_details, once a day at most), and app.data_check_unwired() (from the kit
-- template) lists a registry row with no check function, which a DB test keeps at none.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- from kit sql/data-checks.sql.tmpl
create function app.data_check_unwired() returns setof text language sql stable security definer set search_path = '', pg_temp as $$
  select k.key from app.data_check k where to_regprocedure(format('app.%I(uuid)', 'dc_' || k.key)) is null order by k.key
$$;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_fix_details', 'client', 'transactional', 'Details to check before your job', 'Staff send a client with a job coming the details to fix (data checks, once a day at most).', false);

-- Staff: email a client with a job coming what to fix. A closed warning comes back at once (the reminder is the moment to look again).
create function app.data_check_remind_client(p jsonb) returns jsonb language plpgsql security definer set search_path = '', pg_temp as $$
declare c public.cleanguys_customers; v jsonb;
begin
  select * into c from public.cleanguys_customers where id = (p ->> 'subject_id')::uuid;
  if c.id is null then raise exception 'That client was not found.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.cleanguys_jobs j where j.customer_id = c.id and j.status not in ('cancelled', 'completed', 'invoiced', 'paid')) then
    raise exception 'This client has no job coming.' using errcode = 'P0001'; end if;
  if btrim(coalesce(c.email, '')) = '' then raise exception 'This client has no email address.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.notification_outbox o where o.dedupe_key = 'client_fix_details:' || c.id || ':' || current_date) then
    raise exception 'A reminder went out today. Try again tomorrow.' using errcode = 'P0001'; end if;
  delete from app.data_check_answer a using app.data_check k where a.key = k.key and k.subject = 'client' and a.subject_id = c.id and a.answer = 'later';
  v := app.data_issues_of('client', c.id);
  if jsonb_array_length(v) = 0 then raise exception 'Nothing is open on this client.' using errcode = 'P0001'; end if;
  perform app.notify('client_fix_details', c.email, jsonb_build_object('first_name', split_part(coalesce(c.name, ''), ' ', 1),
    'items', (select string_agg(x ->> 'message', E'\n') from jsonb_array_elements(v) x), 'url', '/account'), 'client_fix_details:' || c.id || ':' || current_date);
  return jsonb_build_object('ok', true, 'n', jsonb_array_length(v));
end $$;
revoke all on function app.data_check_unwired(), app.data_check_remind_client(jsonb) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$when 'staff_do:data_check_remind' then perform app.require_role('dispatch', 'finance'); return app.data_check_remind(p);$o$,
  $n$when 'staff_do:data_check_remind' then perform app.require_role('dispatch', 'finance');
      return case when p ->> 'subject' = 'client' then app.data_check_remind_client(p) else app.data_check_remind(p) end;$n$);

update app.schema_marker set version = 88, applied_at = now();
