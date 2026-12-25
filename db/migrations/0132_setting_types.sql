-- 0132 A setting keeps its type (almash REQ-068). The Settings page sends one text box, so a list saved there (tip choices,
-- balance reminders, academy reminders, dispute alerts, games) was stored as a text and the pages that read a list stopped working.
-- The database now reads what was typed into the type the setting has, or says in plain words what it needs.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- p_old says what the setting holds. A list takes a list or "10, 15, 20"; a table takes a table or its text; three plan numbers have limits.
create function app.setting_fit(p_key text, p_old jsonb, p_new jsonb) returns jsonb language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare v jsonb; t text := btrim(p_new #>> '{}'); x record; v_ok boolean;
begin
  if jsonb_typeof(p_old) = 'array' then
    if jsonb_typeof(p_new) = 'array' then v := p_new;
    else
      select coalesce(jsonb_agg(w order by n), '[]'::jsonb) into v from (
        select n, case when jsonb_typeof(p_old -> 0) = 'number' and i ~ '^[0-9]{1,3}$' then to_jsonb(i::integer) else to_jsonb(i) end w
          from unnest(regexp_split_to_array(regexp_replace(coalesce(t, ''), '[\[\]"]', '', 'g'), '[,;[:space:]]+')) with ordinality q (i, n) where i <> '') q;
    end if;
    if jsonb_typeof(p_old -> 0) = 'number' then
      if jsonb_array_length(v) not between 1 and 12 or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'number' or e::text !~ '^[0-9]{1,3}$') then
        raise exception 'Write whole numbers with commas between them, like 10, 15, 20.' using errcode = 'P0001'; end if;
    elsif jsonb_array_length(v) not between 1 and 40 or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string' or e #>> '{}' !~ '^[a-z][a-z0-9_-]{0,59}$') then
      raise exception 'Write the names in small letters with commas between them.' using errcode = 'P0001';
    end if;
    return v;
  end if;
  if jsonb_typeof(p_old) = 'object' then
    begin v := case when jsonb_typeof(p_new) = 'object' then p_new else t::jsonb end;
    exception when others then v := null; end;
    if v is null or jsonb_typeof(v) <> 'object' or v = '{}'::jsonb then raise exception 'Keep the brackets, quotes and commas as they were and change only the words or times between them.' using errcode = 'P0001'; end if;
    for x in select key, value from jsonb_each(v) loop
      v_ok := jsonb_typeof(x.value) = 'array';
      if v_ok and p_key = 'sched_default_hours' then
        v_ok := x.key ~ '^[0-6]$' and jsonb_array_length(x.value) = 2 and coalesce(x.value ->> 0, '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and coalesce(x.value ->> 1, '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and x.value ->> 0 < x.value ->> 1;
      elsif v_ok then
        v_ok := jsonb_array_length(x.value) > 0 and not exists (select 1 from jsonb_array_elements(x.value) e where jsonb_typeof(e) <> 'string' or btrim(e #>> '{}') = '');
      end if;
      if not v_ok then raise exception 'Check the line for "%": it needs the same form as the others.', x.key using errcode = 'P0001'; end if;
    end loop;
    if p_old ? 'default' and not v ? 'default' then raise exception 'Keep the line "default": it is used when nothing else fits.' using errcode = 'P0001'; end if;
    return v;
  end if;
  if p_key in ('wl_domain_price_cents', 'wl_free_services', 'wl_domain_grace_days') and (coalesce(t, '') !~ '^[0-9]{1,6}$'
     or (p_key = 'wl_domain_price_cents' and t::integer < 100) or (p_key = 'wl_free_services' and t::integer not between 1 and 100) or (p_key = 'wl_domain_grace_days' and t::integer > 60)) then
    raise exception '%', case p_key when 'wl_domain_price_cents' then 'Write the price in cents, 100 or more: 1500 is $15.' when 'wl_free_services' then 'Write a whole number from 1 to 100.' else 'Write a whole number of days from 0 to 60.' end using errcode = 'P0001';
  end if;
  return p_new;
end $$;
revoke all on function app.setting_fit(text, jsonb, jsonb) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.setting_set(jsonb)'::regprocedure, $old$  update app.settings set value = p -> 'value',$old$, $new$  p := jsonb_set(p, '{value}', app.setting_fit(v_key, v_old, p -> 'value'));
  update app.settings set value = p -> 'value',$new$);

-- a list or table that was saved as text before today is read back; one that cannot be read gets its first value
do $$
declare r record; v jsonb;
begin
  for r in select s.key, s.value, d.std::jsonb std from app.settings s join (values
      ('balance_chase_days', '[1, 7, 14]'), ('tip_choices', '[10, 15, 20]'), ('academy_nudge_days', '[1, 2, 4]'), ('dispute_warn_days', '[5, 2, 1]'),
      ('game_kinds', '["wheel", "scratch", "blackjack", "cups", "plinko", "pack", "coin", "dice", "slots", "drop", "mystery", "jar"]')) d (key, std) on d.key = s.key
    where jsonb_typeof(s.value) <> 'array' loop
    begin v := app.setting_fit(r.key, r.std, r.value); exception when raise_exception then v := r.std; end;
    update app.settings set value = v, updated_at = now() where key = r.key;
    insert into app.audit_log (actor, action, subject, detail) values ('migration 0132', 'setting_set', r.key, jsonb_build_object('old', r.value, 'new', v));
  end loop;
end $$;

update app.schema_marker set version = 132, applied_at = now();
