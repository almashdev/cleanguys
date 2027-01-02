-- 0246: a staff role that does not need phone numbers sees them covered; to show one is a press the audit log keeps (contact-masking-by-role)
-- One place decides: app.door, which every staff page, list, search, export and the app's api go through, covers the numbers in the
-- answer before it leaves the database. The live chat's own calls do the same. A call starts from the button: the number goes to the
-- phone line and never to the browser.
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

insert into app.settings (key, value, section, label, hint) values
  ('contacts_sales', '"full"', 'staff', 'Phone numbers for Sales', 'full: shown. press: covered, and a press shows one number and is in the audit log. hidden: always covered. The Call button works in all three.'),
  ('contacts_dispatch', '"full"', 'staff', 'Phone numbers for Dispatch', 'full, press or hidden, as for Sales.'),
  ('contacts_finance', '"press"', 'staff', 'Phone numbers for Finance', 'full, press or hidden, as for Sales.');
select pg_temp.patch_fn('app.setting_fit(text, jsonb, jsonb)'::regprocedure, $old$  return p_new;
end $old$, $new$  if p_key in ('contacts_sales', 'contacts_dispatch', 'contacts_finance') then
    if lower(coalesce(t, '')) not in ('full', 'press', 'hidden') then raise exception 'Write full, press or hidden.' using errcode = 'P0001'; end if;
    return to_jsonb(lower(t));
  end if;
  return p_new;
end $new$);

-- full, press or hidden. An Admin always sees numbers; a role nobody decided about presses first
create function app.contact_level(p_role text) returns text
language sql stable set search_path = '' as $$
  select case when p_role = 'admin' then 'full' else coalesce((select s.value #>> '{}' from app.settings s where s.key = 'contacts_' || p_role and s.value #>> '{}' in ('full', 'press', 'hidden')), 'press') end $$;

-- the fewest digits a search by phone number takes: a covered number cannot be found out digit by digit
create function app.phone_digits_min() returns integer
language sql stable set search_path = '' as $$ select case when current_setting('app.contact_cover', true) in ('press', 'hidden') then 10 else 4 end $$;

-- one number, covered. Our own number is nobody's secret
create function app.contact_cover(p_number text, p_level text) returns text
language sql stable set search_path = '' as $$
  select case when length(d) < 7 or right(d, 10) = right(regexp_replace(app.setting_text('support_phone'), '\D', '', 'g'), 10) then p_number when p_level = 'press' then '••• ••• ' || right(d, 4) else '•••' end
    from regexp_replace(p_number, '\D', '', 'g') d $$;

-- every number in a text somebody wrote
create function app.contact_cover_text(p_text text, p_level text) returns text
language plpgsql stable set search_path = '' as $$
declare m text;
begin
  for m in select distinct x[1] from regexp_matches(p_text, '(?<![0-9A-Za-z-])(\+[0-9]{8,15}|(?:\+?1[ .\u00a0-]?)?(?:\([2-9][0-9]{2}\)|[2-9][0-9]{2})[ .\u00a0\u2011-]?[2-9][0-9]{2}[ .\u00a0\u2011-]?[0-9]{4})(?![0-9A-Za-z-])', 'g') x loop
    p_text := replace(p_text, m, app.contact_cover(m, p_level));
  end loop;
  return p_text;
end $$;

create function app.contact_covered(j jsonb, p_level text, p_key text default '') returns jsonb
language plpgsql stable set search_path = '' as $$
declare t text;
begin
  case jsonb_typeof(j)
    when 'object' then return (select coalesce(jsonb_object_agg(e.key, app.contact_covered(e.value, p_level, e.key)), '{}'::jsonb) from jsonb_each(j) e);
    when 'array' then return (select coalesce(jsonb_agg(app.contact_covered(e.value, p_level, p_key) order by e.ordinality), '[]'::jsonb) from jsonb_array_elements(j) with ordinality e);
    when 'string' then
      t := j #>> '{}';
      if t !~ '[0-9]{4}' then return j; end if;
      if p_key ~ '(^|_)(phone|mobile|tel)(_|$)' then return to_jsonb(app.contact_cover(t, p_level)); end if;
      -- a reference, a key or an address of a page is no phone number, unless it is written as one
      if p_key ~ '(^|_)(id|ids|key|keys|token|url|href|link|number|reference|ref|code|sha256|at)$' and t !~ '^\+[0-9]{8,15}$' then return j; end if;
      return to_jsonb(app.contact_cover_text(t, p_level));
    else return j;
  end case;
end $$;

-- whose number, for the two buttons. Each kind is open to the roles whose pages show it
create function app.contact_of(p_staff uuid, p_role text, p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v_kind text := p ->> 'kind'; v_id uuid := case when p ->> 'id' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then (p ->> 'id')::uuid end; v jsonb; v_roles text[];
begin
  v_roles := case v_kind when 'lead' then array['sales'] when 'quote' then array['sales'] when 'job' then array['sales', 'dispatch', 'finance'] when 'crew' then array['sales', 'dispatch', 'finance']
    when 'client' then array['sales', 'dispatch', 'finance'] when 'partner' then array['sales', 'finance'] when 'chat' then array['sales', 'dispatch'] when 'text' then array['sales', 'dispatch'] end;
  if v_roles is null then raise exception 'Choose whose number.' using errcode = 'P0001'; end if;
  if p_role <> 'admin' and not p_role = any (v_roles) then raise exception 'Your role does not include this.' using errcode = '42501'; end if;
  case v_kind
    when 'lead' then select jsonb_build_object('name', l.name, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', l.phone))) into v from app.lead l where l.id = v_id and app.lead_seen(l.owner_id);
    when 'quote' then select jsonb_build_object('name', q.customer_name, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', q.phone))) into v from public.cleanguys_quotes q where q.id = v_id;
    when 'job' then select jsonb_build_object('name', c.name, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Client', 'phone', c.phone), jsonb_build_object('label', coalesce(j.alt_contact_name, 'Lets the crew in'), 'phone', j.alt_contact_phone)))
      into v from public.cleanguys_jobs j left join public.cleanguys_customers c on c.id = j.customer_id where j.id = v_id;
    when 'crew' then select jsonb_build_object('name', f.name, 'numbers', jsonb_build_array(jsonb_build_object('label', coalesce(f.contact_name, 'Phone'), 'phone', f.phone))) into v from public.cleanguys_fleets f where f.id = v_id;
    when 'client' then select jsonb_build_object('name', c.name, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', c.phone))) into v from public.cleanguys_customers c
      where c.id = v_id and (p_role <> 'finance' or app._inbox_sees(p_staff, 'customer:' || c.id, null));
    when 'partner' then select jsonb_build_object('name', r.name, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', r.phone))) into v from app.referral_partner r where r.id = v_id;
    when 'chat' then select jsonb_build_object('name', c.name, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', c.phone))) into v from app.chat_conversation c where c.id = v_id;
    when 'text' then select jsonb_build_object('name', null, 'numbers', jsonb_build_array(jsonb_build_object('label', 'Phone', 'phone', t.phone))) into v from app.phone_thread t where t.id = v_id;
  end case;
  if v is null then raise exception 'That was not found.' using errcode = 'P0001'; end if;
  v := jsonb_set(v, '{numbers}', (select coalesce(jsonb_agg(n.value order by n.ordinality), '[]'::jsonb) from jsonb_array_elements(v -> 'numbers') with ordinality n where coalesce(btrim(n.value ->> 'phone'), '') <> ''));
  if jsonb_array_length(v -> 'numbers') = 0 then raise exception 'There is no phone number here.' using errcode = 'P0001'; end if;
  return v;
end $$;

-- the press that shows a number. The log holds whose, never the number
create function app.contact_show(p_staff uuid, p_role text, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb := app.contact_of(p_staff, p_role, p);
begin
  if app.contact_level(p_role) = 'hidden' then raise exception 'Your role does not show phone numbers. Use the Call button, or ask an Admin.' using errcode = '42501'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'phone_number.shown', p ->> 'kind' || ':' || (p ->> 'id'), jsonb_build_object('role', p_role));
  return v;
end $$;

-- a call from the button: the answer is for our own server, which hands the number to the phone line and sends the browser the line's page
create function app.contact_call(p_staff uuid, p_role text, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v jsonb; n integer := case when p ->> 'n' ~ '^[0-9]$' then (p ->> 'n')::integer else 0 end;
begin
  if p ->> 'kind' = 'lead' then
    if p_role not in ('admin', 'sales') then raise exception 'Your role does not include this.' using errcode = '42501'; end if;
    v := app.lead_call(p);
  else
    v := app.contact_of(p_staff, p_role, p);
    if v #> array['numbers', n::text] is null then raise exception 'There is no phone number to call.' using errcode = 'P0001'; end if;
    v := jsonb_build_object('phone', v #>> array['numbers', n::text, 'phone'], 'name', v ->> 'name', 'about', jsonb_build_object('kind', p ->> 'kind', 'id', p ->> 'id'));
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'call.started', p ->> 'kind' || ':' || (p ->> 'id'), jsonb_build_object('role', p_role));
  return v;
end $$;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$declare
  v_role  text;$old$, $new$declare
  v_level text;
  v_out   jsonb;
  v_role  text;$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$  perform set_config('app.staff_role', v_role, true);
$old$, $new$  perform set_config('app.staff_role', v_role, true);
  -- suppliers are companies we buy from, not people who trusted us with a number: their pages stay as they are
  -- a form that was filled with a covered number would save the cover over the number
  if p_call like '%\_do' and p::text like '%•••%' then raise exception 'A covered phone number cannot be saved. Leave it as it was, or show the number first.' using errcode = 'P0001'; end if;
  v_level := app.contact_level(v_role);
  if v_level <> 'full' and coalesce(current_setting('app.contact_cover', true), '') = '' and p_name not in ('contact_show', 'contact_call') and p_name not like 'sourcing%' then
    perform set_config('app.contact_cover', v_level, true);
    v_out := app.contact_covered(app.door(p_staff, p_aal, p_call, p_name, p), v_level);
    perform set_config('app.contact_cover', '', true);
    return v_out;
  end if;
$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_read:settings' then$old$, $new$    when 'staff_do:contact_show' then return app.contact_show(p_staff, v_role, p);
    when 'staff_do:contact_call' then return app.contact_call(p_staff, v_role, p);
    when 'admin_read:settings' then$new$);

-- the two presses write their own line in the log
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$p_name not in ('inbox_do', 'mail_customer') then$old$, $new$p_name not in ('inbox_do', 'mail_customer', 'contact_show', 'contact_call') then$new$);

-- the live chat's calls name the staff member themselves
create function app.chat_covered(p_name text, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_level text := app.contact_level(app._inbox_role((p ->> 'p_by')::uuid)); v_out jsonb;
begin
  perform set_config('app.contact_cover', v_level, true);
  v_out := public.server(p_name, p);
  perform set_config('app.contact_cover', '', true);
  return case when v_level = 'full' then v_out else app.contact_covered(v_out, v_level) end;
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$  case p_name
    when 'view_as_state'$old$, $new$  if p_name like 'kit\_chat\_%' and p ->> 'p_by' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' and coalesce(current_setting('app.contact_cover', true), '') = '' then return app.chat_covered(p_name, p); end if;
  case p_name
    when 'view_as_state'$new$);

-- a search by digits: with covered numbers only a whole number is looked up
select pg_temp.patch_fn('app.search_all(jsonb)'::regprocedure, 'length(dg) >= 4', 'length(dg) >= app.phone_digits_min()');
select pg_temp.patch_fn('app.jobs_list(jsonb)'::regprocedure, 'length(q.d) >= 4', 'length(q.d) >= app.phone_digits_min()');
select pg_temp.patch_fn('app._inbox_find(text)'::regprocedure, 'length(q.n) >= 4', 'length(q.n) >= app.phone_digits_min()');

-- the words of a conversation are searched as they are shown, so a part of a covered number finds nobody
create function app._inbox_says(p_name text, p_email text, p_phone text, p_words text, p_q text) returns boolean
language sql stable set search_path = '' as $$
  select case when current_setting('app.contact_cover', true) in ('press', 'hidden')
    then position(p_q in lower(app.contact_cover_text(concat_ws(' ', p_name, p_email, p_words), current_setting('app.contact_cover', true)))) > 0
      or length(regexp_replace(p_q, '\D', '', 'g')) >= app.phone_digits_min() and position(regexp_replace(p_q, '\D', '', 'g') in regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) > 0
    else position(p_q in lower(concat_ws(' ', p_name, p_email, p_phone, p_words))) > 0 end $$;
select pg_temp.patch_fn('app._inbox_list(uuid, text, text, integer, app.inbox_at[], integer)'::regprocedure,
  $old$lower(concat_ws(' ', h.name, h.email, h.phone, h.words)) like '%' || replace(replace(p_q, '\', '\\'), '%', '\%') || '%'$old$, $new$app._inbox_says(h.name, h.email, h.phone, h.words, p_q)$new$);

-- the inbox had its own rule for Finance (0234): it is this one now
create or replace function app._inbox_shown(p_staff uuid, j jsonb) returns jsonb
language sql stable set search_path = app, pg_temp as $$ select j $$;

revoke all on function app.contact_level(text), app.phone_digits_min(), app._inbox_says(text, text, text, text, text), app.contact_cover(text, text), app.contact_cover_text(text, text), app.contact_covered(jsonb, text, text), app.contact_of(uuid, text, jsonb),
  app.contact_show(uuid, text, jsonb), app.contact_call(uuid, text, jsonb), app.chat_covered(text, jsonb) from public, anon, authenticated;
update app.schema_marker set version = 246, applied_at = now();
