-- 0247: one person with several accounts becomes one (account-merge): an Admin looks at a preview, presses, and can take it back
-- Clients only. A crew company has agreements, a bank account and payouts in its own name, so two companies never become one here.
-- What is kept is written down row by row: every row that moved, every empty field that was filled and the whole of the account that
-- went. Every address still signs in: an address of a merged account stands for the account that was kept (app.client_main).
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

-- kept and gone are no foreign keys: the account that went is not in the list of clients any more, and the one that was kept may go in a later merge
create table app.account_merge (
  id uuid primary key default gen_random_uuid(),
  kept uuid not null, gone uuid not null, kept_email text not null, gone_email text not null,
  gone_row jsonb not null, filled jsonb not null default '{}', moved jsonb not null default '[]',
  merged_at timestamptz not null default now(), merged_by uuid references app.staff(id) on delete set null,
  undone_at timestamptz, undone_by uuid references app.staff(id) on delete set null,
  erased_at timestamptz,
  check (kept <> gone));
create index account_merge_kept on app.account_merge (kept);
create index account_merge_gone on app.account_merge (gone);
create index account_merge_merged_by on app.account_merge (merged_by);
create index account_merge_undone_by on app.account_merge (undone_by);
create table app.client_alias (
  email text primary key check (email = lower(btrim(email))),
  customer_id uuid not null references public.cleanguys_customers(id),
  merge_id uuid not null references app.account_merge(id) on delete cascade);
create index client_alias_customer on app.client_alias (customer_id);
create index client_alias_merge on app.client_alias (merge_id);
alter table app.account_merge enable row level security;
alter table app.client_alias enable row level security;
revoke all on app.account_merge, app.client_alias from public, anon, authenticated;

-- the address an account is kept under: of a merged account the kept one, of any other address itself
create function app.client_main(p_email text) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select lower(c.email) from app.client_alias a join public.cleanguys_customers c on c.id = a.customer_id where a.email = lower(btrim(p_email))), lower(btrim(p_email))) $$;
-- every address of one person
create function app.client_addresses(p_email text) returns text[]
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select array[lower(btrim(p_email))] || coalesce((select array_agg(a.email) from app.client_alias a join public.cleanguys_customers c on c.id = a.customer_id where lower(c.email) = lower(btrim(p_email))), '{}') $$;

-- a new row written with an address of a merged account belongs to the account that was kept
create function app.client_alias_row() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_col text := tg_argv[0]; v_id uuid; v_email text; r jsonb;
begin
  select a.customer_id, lower(c.email) into v_id, v_email from app.client_alias a join public.cleanguys_customers c on c.id = a.customer_id where a.email = lower(btrim(to_jsonb(new) ->> v_col));
  if v_id is null then return new; end if;
  r := jsonb_build_object(v_col, v_email);
  if tg_nargs > 1 then r := r || jsonb_build_object(tg_argv[1], v_id); end if;
  return jsonb_populate_record(new, r);
end $$;
create trigger client_alias_row before insert or update of customer_email on public.cleanguys_quotes for each row execute function app.client_alias_row('customer_email', 'customer_id');
create trigger client_alias_row before insert or update of customer_email on public.cleanguys_jobs for each row execute function app.client_alias_row('customer_email', 'customer_id');
create trigger client_alias_row before insert or update of customer_email on app.job_series for each row execute function app.client_alias_row('customer_email', 'customer_id');
create trigger client_alias_row before insert or update of customer_email on public.cleanguys_invoices for each row execute function app.client_alias_row('customer_email');
create trigger client_alias_row before insert or update of email on app.quote_request for each row execute function app.client_alias_row('email');

-- what belongs to a client, and how each row names them. Leads stay as the person wrote them; the inbox puts them with the account.
-- taken: the account that is kept has such a row already ($2 is its name), so this one stays. Every other column that holds a client is
-- in the list of db/tests/*_account_merge.sql with the reason it stays; a new one goes here or there
create function app._merge_columns() returns table (tbl regclass, pk text, col text, names text, label text, taken text)
language sql immutable set search_path = '' as $$
  values ('public.cleanguys_jobs'::regclass, 'id', 'customer_id', 'id', 'jobs', null::text), ('public.cleanguys_jobs', 'id', 'customer_email', 'email', 'jobs', null),
    ('public.cleanguys_quotes', 'id', 'customer_id', 'id', 'quotes', null), ('public.cleanguys_quotes', 'id', 'customer_email', 'email', 'quotes', null),
    ('app.job_series', 'id', 'customer_id', 'id', 'repeat plans', null), ('app.job_series', 'id', 'customer_email', 'email', 'repeat plans', null),
    ('public.cleanguys_invoices', 'id', 'customer_email', 'email', 'invoices', null), ('app.quote_request', 'id', 'email', 'email', 'quote requests', null),
    ('app.payment', 'id', 'party_id', 'id', 'payments', null), ('app.payment_request', 'id', 'party_id', 'id', 'payment links', null),
    ('app.document', 'id', 'party_id', 'id', 'signed papers', null), ('app.sign_request', 'id', 'party_id', 'id', 'papers to sign', null),
    ('app.promo_code', 'code', 'customer_id', 'id', 'reward codes', null), ('app.referral', 'id', 'referrer_id', 'id', 'friends told', null),
    ('app.chat_conversation', 'id', 'client_email', 'email', 'chats', null), ('app.inbound_mail', 'id', 'person', 'person', 'emails from them', null),
    ('app.phone_thread', 'id', 'person_id', 'id', null, null), ('app.inbox_state', 'conv', 'link_to', 'person', null, null),
    ('app.push_device', 'token', 'email', 'email', 'phones with the app', null), ('app.glance_phone', 'token', 'who', 'who', null, null), ('app.client_alias', 'email', 'customer_id', 'id', null, null),
    ('app.sign_doc_signer', 'id', 'party_id', 'id', 'papers to sign', null), ('app.notice_day_line', 'id', 'who', 'who', null, null),
    ('app.notice_choice', 'kind', 'who', 'who', null, 'exists (select 1 from app.notice_choice o where o.who = $2 and o.kind = t.kind)'),
    ('app.season_notice', 'id', 'email', 'email', null, 'exists (select 1 from app.season_notice o where o.email = $2 and o.service_slug = t.service_slug and o.year = t.year)') $$;
create function app._merge_name(c public.cleanguys_customers, p_names text) returns text
language sql immutable set search_path = '' as $$
  select case p_names when 'id' then c.id::text when 'email' then lower(c.email) when 'who' then 'client:' || lower(c.email) when 'person' then 'customer:' || c.id end $$;
-- the fields that are filled when the account that is kept has none
create function app._merge_fields() returns text[] language sql immutable set search_path = '' as $$
  select array['auth_user_id', 'name', 'phone', 'address', 'city', 'company_name', 'birthday', 'welcomed_at'] $$;

create function app._merge_client(p_id text) returns public.cleanguys_customers
language plpgsql stable set search_path = '' as $$
declare c public.cleanguys_customers;
begin
  select * into c from public.cleanguys_customers where id = case when p_id ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then p_id::uuid end;
  if c.id is null then raise exception 'That client was not found.' using errcode = 'P0001'; end if;
  return c;
end $$;

-- the preview: what moves, what is filled, what to check, and a fingerprint of both accounts as they are now
create function app.account_merge_preview(p jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare k public.cleanguys_customers := app._merge_client(p ->> 'keep'); g public.cleanguys_customers := app._merge_client(p ->> 'gone'); r record; n integer; v_n jsonb := '{}'; v_all jsonb := '[]'; v_fill jsonb; v_warn text[] := '{}'; side record;
begin
  if k.id = g.id then raise exception 'Choose two different accounts.' using errcode = 'P0001'; end if;
  for r in select * from app._merge_columns() loop
    execute format('select count(*) from %s where lower(%I::text) = lower($1)', r.tbl, r.col) into n using app._merge_name(g, r.names);
    v_all := v_all || to_jsonb(n);
    if r.label is not null then v_n := jsonb_set(v_n, array[r.label], to_jsonb(greatest(n, coalesce((v_n ->> r.label)::integer, 0)))); end if;
  end loop;
  select coalesce(jsonb_object_agg(f, to_jsonb(g) -> f), '{}') into v_fill from unnest(app._merge_fields()) f where nullif(to_jsonb(k) ->> f, '') is null and nullif(to_jsonb(g) ->> f, '') is not null;
  if app.phone_e164(k.phone) is distinct from app.phone_e164(g.phone) and k.phone is not null and g.phone is not null then v_warn := v_warn || 'The phone numbers differ. The number of the account you keep stays; the other one is in the record.'::text; end if;
  if nullif(k.name, '') is not null and lower(k.name) is distinct from lower(g.name) and nullif(g.name, '') is not null then v_warn := v_warn || 'The names differ. Check that this is one person, not two people in one home.'::text; end if;
  if exists (select 1 from app.payment_customer where party_id = k.id and method_id is not null) and exists (select 1 from app.payment_customer where party_id = g.id and method_id is not null) then
    v_warn := v_warn || 'Both have a saved card. The card of the account you keep stays in use; the other one is used again only if you undo.'::text; end if;
  if not app.email_may_send(g.email, 'marketing') and app.email_may_send(k.email, 'marketing') then v_warn := v_warn || 'The other address said no to offers. That holds for the merged account too.'::text; end if;
  return jsonb_build_object('keep', app._merge_card(k), 'gone', app._merge_card(g),
    'moves', (select coalesce(jsonb_agg(jsonb_build_object('label', e.key, 'n', e.value) order by e.key), '[]') from jsonb_each(v_n) e where e.value <> '0'),
    'fills', (select coalesce(jsonb_agg(case f when 'company_name' then 'company name' else f end order by f), '[]') from jsonb_object_keys(v_fill) f where f not in ('auth_user_id', 'welcomed_at')),
    'warnings', to_jsonb(v_warn), 'fingerprint', md5(to_jsonb(k)::text || to_jsonb(g)::text || v_all::text || v_warn::text));
end $$;
create function app._merge_card(c public.cleanguys_customers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'city', c.city, 'company', c.company_name, 'since', c.created_at,
    'jobs', (select count(*) from public.cleanguys_jobs j where j.customer_id = c.id or lower(j.customer_email) = lower(c.email)),
    'addresses', (select coalesce(jsonb_agg(a.email order by a.email), '[]') from app.client_alias a where a.customer_id = c.id)) $$;

create function app.account_merge(p_staff uuid, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare k public.cleanguys_customers; g public.cleanguys_customers; v_id uuid; r record; v_ids jsonb; v_moved jsonb := '[]'; v_filled jsonb := '{}'; f text; v_quiet text := coalesce(current_setting('app.quiet', true), '');
begin
  -- the two rows first, in one order, so two presses wait for each other
  perform 1 from public.cleanguys_customers where id::text in (p ->> 'keep', p ->> 'gone') order by id for update;
  if app.account_merge_preview(p) ->> 'fingerprint' is distinct from p ->> 'fingerprint' then raise exception 'Something changed since you looked. Look at the preview again.' using errcode = 'P0001'; end if;
  k := app._merge_client(p ->> 'keep'); g := app._merge_client(p ->> 'gone');
  -- nobody is told about a job or a quote because its account changed
  perform set_config('app.quiet', '1', true);
  insert into app.account_merge (kept, gone, kept_email, gone_email, gone_row, merged_by) values (k.id, g.id, lower(k.email), lower(g.email), to_jsonb(g), p_staff) returning id into v_id;
  for r in select * from app._merge_columns() loop
    if app._merge_name(k, r.names) = app._merge_name(g, r.names) then continue; end if;
    execute format('with u as (update %1$s t set %2$I = $2::%4$s where lower(t.%2$I::text) = lower($1) and not coalesce(%5$s, false) returning t.%3$I::text id) select coalesce(jsonb_agg(id), ''[]'') from u', r.tbl, r.col, r.pk,
      (select format_type(a.atttypid, a.atttypmod) from pg_catalog.pg_attribute a where a.attrelid = r.tbl and a.attname = r.col), coalesce(r.taken, 'false')) into v_ids using app._merge_name(g, r.names), app._merge_name(k, r.names);
    if v_ids <> '[]' then v_moved := v_moved || jsonb_build_object('tbl', r.tbl::text, 'pk', r.pk, 'col', r.col, 'old', app._merge_name(g, r.names), 'new', app._merge_name(k, r.names), 'ids', v_ids); end if;
  end loop;
  -- a saved card moves when there is none yet
  if not exists (select 1 from app.payment_customer where party_id = k.id) then
    update app.payment_customer set party_id = k.id where party_id = g.id returning jsonb_build_array(customer_id) into v_ids;
    if found then v_moved := v_moved || jsonb_build_object('tbl', 'app.payment_customer', 'pk', 'customer_id', 'col', 'party_id', 'old', g.id, 'new', k.id, 'ids', v_ids); end if;
  end if;
  -- empty fields are filled; a no to texts or to offers holds for the merged account
  delete from public.cleanguys_customers where id = g.id;
  foreach f in array app._merge_fields() loop
    if nullif(to_jsonb(k) ->> f, '') is null and nullif(to_jsonb(g) ->> f, '') is not null then v_filled := v_filled || jsonb_build_object(f, to_jsonb(g) -> f); end if;
  end loop;
  if k.texts_on and not g.texts_on then v_filled := v_filled || '{"texts_on": false}'; end if;
  update public.cleanguys_customers c set auth_user_id = n.auth_user_id, name = n.name, phone = n.phone, address = n.address, city = n.city, company_name = n.company_name, birthday = n.birthday, welcomed_at = n.welcomed_at, texts_on = n.texts_on
    from jsonb_populate_record(k, v_filled) n where c.id = k.id;
  if not app.email_may_send(g.email, 'marketing') and app.email_may_send(k.email, 'marketing') or exists (select 1 from app.contact_consent c where c.email = lower(g.email) and c.channel = 'email' and c.brand_id = 'cleanguys' and c.status = 'withdrawn'
      and not exists (select 1 from app.contact_consent n where n.email = c.email and n.channel = c.channel and n.brand_id = c.brand_id and n.at > c.at)) then
    insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(k.email), 'cleanguys', 'email', 'withdrawn', 'express');
    insert into app.email_suppression (address, reason) values (lower(k.email), 'unsubscribe') on conflict (address) do nothing;
  end if;
  -- a browser or phone that was known stays known
  insert into app.known_device (who, device, first_at, last_at) select 'client:' || lower(k.email), d.device, d.first_at, d.last_at from app.known_device d where d.who = 'client:' || lower(g.email) on conflict do nothing;
  if lower(k.email) <> lower(g.email) then insert into app.client_alias (email, customer_id, merge_id) values (lower(g.email), k.id, v_id); end if;
  update app.account_merge set moved = v_moved, filled = v_filled where id = v_id;
  update app.inbox_sync set full_at = null where one;
  perform set_config('app.quiet', v_quiet, true);
  perform app._merge_tell(v_id, false);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'account.merged', 'client:' || k.id, jsonb_build_object('merge', v_id, 'gone', g.id, 'rows', (select coalesce(sum(jsonb_array_length(m -> 'ids')), 0) from jsonb_array_elements(v_moved) m)));
  perform app.live_bump(array['jobs', 'quotes', 'messages']);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- both addresses are told, each once
create function app._merge_tell(p_merge uuid, p_undone boolean) returns void
language plpgsql set search_path = '' as $$
declare m app.account_merge; a text;
begin
  select * into m from app.account_merge where id = p_merge;
  foreach a in array case when m.kept_email = m.gone_email then array[m.kept_email] else array[m.kept_email, m.gone_email] end loop
    perform app.notify('account_merged', a, jsonb_build_object('first_name', split_part(coalesce((select c.name from public.cleanguys_customers c where c.id = m.kept), m.gone_row ->> 'name', ''), ' ', 1),
      'kept', m.kept_email, 'other', m.gone_email, 'undone', p_undone), 'account_merged:' || m.id || ':' || p_undone || ':' || a);
  end loop;
end $$;

create function app.account_merge_undo(p_staff uuid, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare m app.account_merge; x jsonb; r record; k public.cleanguys_customers; v_back jsonb; f text; v_quiet text := coalesce(current_setting('app.quiet', true), '');
begin
  select * into m from app.account_merge where id::text = p ->> 'id' for update;
  if m.id is null then raise exception 'That merge was not found.' using errcode = 'P0001'; end if;
  if m.undone_at is not null then raise exception 'This merge was undone already.' using errcode = 'P0001'; end if;
  if m.erased_at is not null then raise exception 'The client deleted this account, so there is nothing to bring back.' using errcode = 'P0001'; end if;
  select * into k from public.cleanguys_customers where id = m.kept for update;
  if k.id is null then raise exception 'This account was merged again later. Undo the later merge first.' using errcode = 'P0001'; end if;
  perform set_config('app.quiet', '1', true);
  insert into public.cleanguys_customers select * from jsonb_populate_record(null::public.cleanguys_customers, m.gone_row);
  delete from app.client_alias where merge_id = m.id;
  for x in select * from jsonb_array_elements(m.moved) loop
    -- only what this merge moved, and only where nobody changed it since
    select t.oid::regclass as tbl, format_type(a.atttypid, a.atttypmod) as typ into r from pg_catalog.pg_class t join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attname = x ->> 'col' where t.oid = (x ->> 'tbl')::regclass;
    execute format('update %1$s set %2$I = $1::%4$s where %3$I::text = any ($2) and %2$I::text = $3', r.tbl, x ->> 'col', x ->> 'pk', r.typ) using x ->> 'old', array(select jsonb_array_elements_text(x -> 'ids')), x ->> 'new';
  end loop;
  -- a field that was filled is empty again, unless it was changed since
  v_back := to_jsonb(k);
  for f in select jsonb_object_keys(m.filled) loop
    if v_back -> f = m.filled -> f then v_back := v_back || jsonb_build_object(f, case when f = 'texts_on' then true end); end if;
  end loop;
  update public.cleanguys_customers c set auth_user_id = n.auth_user_id, name = n.name, phone = n.phone, address = n.address, city = n.city, company_name = n.company_name, birthday = n.birthday, welcomed_at = n.welcomed_at, texts_on = n.texts_on
    from jsonb_populate_record(null::public.cleanguys_customers, v_back) n where c.id = k.id;
  update app.account_merge set undone_at = now(), undone_by = p_staff where id = m.id;
  update app.inbox_sync set full_at = null where one;
  perform set_config('app.quiet', v_quiet, true);
  perform app._merge_tell(m.id, true);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'account.merge_undone', 'client:' || m.kept, jsonb_build_object('merge', m.id, 'gone', m.gone));
  perform app.live_bump(array['jobs', 'quotes', 'messages']);
  return jsonb_build_object('ok', true);
end $$;

-- the page: accounts that look like one person, a search, and every merge
create function app.account_merges(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  with c as (select x.*, app.phone_e164(x.phone) tel, app.email_key(x.email) mail from public.cleanguys_customers x where coalesce(x.name, x.phone) is not null),
  q as (select nullif(lower(btrim(left(coalesce(p ->> 'q', ''), 80))), '') t)
  select jsonb_build_object(
    'pairs', (select coalesce(jsonb_agg(jsonb_build_object('keep', app._merge_card(ka), 'gone', app._merge_card(kb), 'why', z.why)), '[]') from (
        select a.id a, b.id b, case when a.mail = b.mail then 'The same mailbox' else 'The same phone number' end why from c a join c b on (a.created_at, a.id) < (b.created_at, b.id) and (a.tel = b.tel or a.mail = b.mail)
         order by b.created_at desc limit 20) z join public.cleanguys_customers ka on ka.id = z.a join public.cleanguys_customers kb on kb.id = z.b),
    'found', (select coalesce(jsonb_agg(app._merge_card(y)), '[]') from (select x.* from public.cleanguys_customers x, q where length(q.t) >= 2 and (position(q.t in lower(concat_ws(' ', x.name, x.company_name, x.email))) > 0
         or length(regexp_replace(q.t, '\D', '', 'g')) >= 4 and position(regexp_replace(q.t, '\D', '', 'g') in regexp_replace(coalesce(x.phone, ''), '\D', '', 'g')) > 0) order by x.created_at desc limit 12) y),
    'merges', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kept', m.kept_email, 'gone', m.gone_email, 'name', m.gone_row ->> 'name', 'at', m.merged_at, 'by', (select s.name from app.staff s where s.id = m.merged_by),
        'rows', (select coalesce(sum(jsonb_array_length(o -> 'ids')), 0) from jsonb_array_elements(m.moved) o), 'undone_at', m.undone_at, 'undone_by', (select s.name from app.staff s where s.id = m.undone_by),
        'can_undo', m.undone_at is null and m.erased_at is null and exists (select 1 from public.cleanguys_customers k where k.id = m.kept)) order by m.merged_at desc), '[]') from (select * from app.account_merge order by merged_at desc limit 50) m)) $$;

-- "delete my account" takes the merged accounts with it: their addresses, what was kept of them, and the sign-ins (the answer names them for our server)
create function app.client_delete_all(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v_main text := app.client_main(p ->> 'email'); v_id uuid; a text; v_also text[]; v jsonb;
begin
  v_also := (app.client_addresses(v_main))[2:];
  select id into v_id from public.cleanguys_customers where lower(email) = v_main order by created_at limit 1;
  v := app.client_delete(p || jsonb_build_object('email', v_main));
  delete from app.client_alias where customer_id = v_id;
  foreach a in array coalesce(v_also, '{}') loop perform app.client_delete(jsonb_build_object('email', a)); end loop;
  with recursive old as (select m.id, m.gone from app.account_merge m where m.kept = v_id and m.undone_at is null union select m.id, m.gone from app.account_merge m join old o on m.kept = o.gone where m.undone_at is null)
  update app.account_merge set erased_at = now(), gone_row = jsonb_build_object('id', gone), filled = '{}', gone_email = 'deleted', kept_email = 'deleted' where id in (select id from old) or v_id in (kept, gone);
  return v || jsonb_build_object('also', to_jsonb(v_main || coalesce(v_also, '{}')));
end $$;

-- ---- every address signs in to the one account
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$  if p_name like 'kit\_chat\_%'$old$, $new$  -- a signed-in client, by any address of theirs. Signing in itself keeps the address it was asked for
  if p ? 'email' and (p_name like 'client\_%' and p_name not in ('client_login_begin', 'client_login_finish', 'client_error_add') or p_name like 'push\_%' or p_name like 'glance\_%' or p_name in ('job_change_ask', 'job_date_answer', 'job_cancel_client'))
     and exists (select 1 from app.client_alias a where a.email = lower(btrim(p ->> 'email'))) then p := p || jsonb_build_object('email', app.client_main(p ->> 'email')); end if;
  if p_name like 'kit\_chat\_%'$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$return app.client_delete(p);$old$, $new$return app.client_delete_all(p);$new$);
select pg_temp.patch_fn('app.customer_for(text, text, text, text, text)'::regprocedure, $old$v_email text := lower(btrim(coalesce(p_email, '')));$old$, $new$v_email text := app.client_main(coalesce(p_email, ''));$new$);
select pg_temp.patch_fn('app.chat_mine(jsonb)'::regprocedure, $old$v_client text := lower(nullif(btrim(p ->> 'client'), ''));$old$, $new$v_client text := app.client_main(nullif(btrim(p ->> 'client'), ''));$new$);
select pg_temp.patch_fn('app.chat_mine(jsonb)'::regprocedure, $old$lower(c.email) <> v_client$old$, $new$app.client_main(c.email) <> v_client$new$);
select pg_temp.patch_fn('app._mail_person(text)'::regprocedure, $old$lower(c.email) = lower(btrim(p_email))$old$, $new$lower(c.email) = app.client_main(p_email)$new$);
select pg_temp.patch_fn('app._mail_people(text)'::regprocedure, $old$lower(j.customer_email) = p_address$old$, $new$lower(j.customer_email) = app.client_main(p_address)$new$);
select pg_temp.patch_fn('app._inbox_people()'::regprocedure, $old$where app._inbox_ours(c.id, c.email)$old$, $new$where app._inbox_ours(c.id, c.email)
  union all select 'customer:' || c.id, a.email, app.phone_e164(m.gone_row ->> 'phone') from app.client_alias a join public.cleanguys_customers c on c.id = a.customer_id join app.account_merge m on m.id = a.merge_id where app._inbox_ours(c.id, c.email)$new$);
select pg_temp.patch_fn('app.client_updates(text, text)'::regprocedure, $old$to_address = lower(btrim(coalesce(p_email, '')))$old$, $new$to_address = any (app.client_addresses(coalesce(p_email, '')))$new$);
-- an entry in the books keeps the account it was made for; its name is the account that was kept
select pg_temp.patch_fn('app.ledger_party(uuid)'::regprocedure, $old$from public.cleanguys_customers where id = p_id))$old$, $new$from public.cleanguys_customers where id = p_id),
    (select coalesce(c.name, c.email) from app.account_merge m join public.cleanguys_customers c on c.id = m.kept where m.gone = p_id and m.undone_at is null order by m.merged_at desc limit 1))$new$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:view_as_start' then$old$, $new$    when 'admin_read:account_merges' then return app.account_merges(p);
    when 'admin_read:account_merge_preview' then return app.account_merge_preview(p);
    when 'admin_do:account_merge' then return app.account_merge(p_staff, p);
    when 'admin_do:account_merge_undo' then return app.account_merge_undo(p_staff, p);
    when 'admin_do:view_as_start' then$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$'contact_show', 'contact_call') then
    insert$old$, $new$'contact_show', 'contact_call', 'view_as_start', 'account_merge', 'account_merge_undo') then
    insert$new$);

insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('account_merged', 'account', 'account', 'Accounts merged', 'An Admin merged two accounts of one client, or took a merge back. Both addresses are told.');

revoke all on function app.client_main(text), app.client_addresses(text), app.client_alias_row(), app._merge_columns(), app._merge_name(public.cleanguys_customers, text), app._merge_fields(), app._merge_client(text), app.account_merge_preview(jsonb),
  app._merge_card(public.cleanguys_customers), app.account_merge(uuid, jsonb), app._merge_tell(uuid, boolean), app.account_merge_undo(uuid, jsonb), app.account_merges(jsonb), app.client_delete_all(jsonb) from public, anon, authenticated;
update app.schema_marker set version = 247, applied_at = now();
