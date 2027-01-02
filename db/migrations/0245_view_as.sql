-- 0245: an Admin sees a client's or a crew company's account as that person sees it, and can change nothing there (view-as-read-only)
-- How it holds: the website and the app do not get the person's email or session, only 'view:<hash of a one-use key>'. public.server
-- is the only place that knows what it stands for. It sets the whole transaction to read only before it looks anything up, so
-- Postgres itself refuses every write, also one in a function nobody thought of. The private links in the answers (a quote, an
-- invoice, a tip) are replaced by stand-ins that only open while the look lasts, and read only as well.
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

create table app.view_as (
  id           uuid primary key default gen_random_uuid(),
  staff_id     uuid not null references app.staff (id) on delete cascade,
  sid          text check (length(sid) <= 200),
  kind         text not null check (kind in ('client', 'crew')),
  subject_id   uuid not null,
  token_sha256 text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  started_at   timestamptz not null default now(),
  ends_at      timestamptz not null,
  ended_at     timestamptz,
  check (ends_at > started_at)
);
create index view_as_staff on app.view_as (staff_id);
create index view_as_open on app.view_as (ends_at) where ended_at is null;
alter table app.view_as enable row level security;
revoke all on app.view_as from public, anon, authenticated;
comment on table app.view_as is 'An Admin looking at a client''s or a crew company''s account, read only. Kept as the record of who looked at whom and when.';

insert into app.settings (key, value, section, label, hint) values
  ('view_as_minutes', '20', 'staff', 'Looking at a client''s or a company''s account ends after (minutes)', 'From 5 to 60. An Admin can look again after it ends. Nothing can be changed while looking.');
-- its range is in app.setting_range (0273)

-- the look that is open now for this key: the Admin is still an Admin and still signed in
create function app.view_open(p_sha256 text) returns app.view_as
language sql stable set search_path = '' as $$
  select v from app.view_as v join app.staff s on s.id = v.staff_id
   where v.token_sha256 = p_sha256 and v.ended_at is null and v.ends_at > now() and s.active and s.suspended_at is null and (s.owner or s.role = 'admin')
     and not exists (select 1 from app.revoked_sessions r where r.sid = v.sid or r.sid = 'staff:' || v.staff_id and r.revoked_at >= v.started_at) $$;

create function app.view_name(v app.view_as) returns text
language sql stable set search_path = '' as $$
  select case v.kind when 'client' then (select coalesce(nullif(btrim(c.name), ''), c.email) from public.cleanguys_customers c where c.id = v.subject_id)
    else (select f.name from public.cleanguys_fleets f where f.id = v.subject_id) end $$;

-- an Admin opens the look. One at a time: the one before it ends
create function app.view_as_start(p_staff uuid, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v app.view_as; v_id uuid := case when p ->> 'id' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then (p ->> 'id')::uuid end; v_kind text := p ->> 'kind';
begin
  if v_kind is null or v_kind not in ('client', 'crew') then raise exception 'Choose a client or a crew company.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'That did not work. Try again.' using errcode = 'P0001'; end if;
  if v_kind = 'client' and not exists (select 1 from public.cleanguys_customers c where c.id = v_id) then raise exception 'That client was not found.' using errcode = 'P0001'; end if;
  if v_kind = 'crew' then
    if not exists (select 1 from public.cleanguys_fleets f where f.id = v_id) then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
    if exists (select 1 from public.cleanguys_fleets f where f.id = v_id and f.status in ('declined', 'suspended')) then
      raise exception 'This company cannot sign in, so there is no account to see.' using errcode = 'P0001';
    end if;
  end if;
  update app.view_as set ended_at = now() where staff_id = p_staff and ended_at is null;
  insert into app.view_as (staff_id, sid, kind, subject_id, token_sha256, ends_at)
    values (p_staff, left(p ->> 'sid', 200), v_kind, v_id, p ->> 'token_sha256', now() + make_interval(mins => least(greatest(app.setting_int('view_as_minutes', 20), 5), 60))) returning * into v;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'view_as.started', v_kind || ':' || v_id, jsonb_build_object('view', v.id, 'ends_at', v.ends_at));
  return jsonb_build_object('ok', true, 'kind', v.kind, 'name', app.view_name(v), 'ends_at', v.ends_at);
end $$;

-- whose account it is and until when, for the banner. Null once it has ended
create function app.view_as_state(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('kind', v.kind, 'id', v.subject_id, 'name', app.view_name(v), 'ends_at', v.ends_at,
      'email', case v.kind when 'client' then (select c.email from public.cleanguys_customers c where c.id = v.subject_id) else (select f.owner_email from public.cleanguys_fleets f where f.id = v.subject_id) end)
    from app.view_open(p ->> 'token_sha256') v where v.id is not null $$;

create function app.view_as_end(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v app.view_as;
begin
  update app.view_as set ended_at = now() where token_sha256 = p ->> 'token_sha256' and ended_at is null and ends_at > now() returning * into v;
  if found then insert into app.audit_log (actor, action, subject, detail) values (v.staff_id::text, 'view_as.ended', v.kind || ':' || v.subject_id, jsonb_build_object('view', v.id)); end if;
  return jsonb_build_object('ok', true);
end $$;

-- the private links of this account: each is the key to a page where its holder accepts, pays or tips
create function app.view_links(v app.view_as) returns table (key text, shown text)
language sql stable set search_path = '' as $$
  select t, md5(v.token_sha256 || ':' || t)::uuid::text from (
    select q.view_token::text from public.cleanguys_quotes q where case v.kind when 'client' then lower(q.customer_email) = (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id) else q.site_id = v.subject_id end
    union all select i.view_token::text from public.cleanguys_invoices i left join public.cleanguys_jobs j on j.id = i.job_id
      where case v.kind when 'client' then lower(i.customer_email) = (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id) or lower(j.customer_email) = (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id) else j.site_id = v.subject_id end
    union all select r.view_token::text from app.quote_request r where v.kind = 'client' and lower(r.email) = (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id)
    union all select x::text from public.cleanguys_jobs j cross join lateral unnest(array[j.tip_token::text, j.ics_token::text]) x
      where case v.kind when 'client' then lower(j.customer_email) = (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id) else j.site_id = v.subject_id end) k(t) where t is not null $$;

-- the open look a stand-in link belongs to
create function app.view_of_link(p_token text, out view_id uuid, out key text)
language sql stable set search_path = '' as $$
  select o.id, l.key from app.view_as v cross join lateral app.view_open(v.token_sha256) o cross join lateral app.view_links(o) l
   where v.ended_at is null and v.ends_at > now() and o.id is not null and l.shown = p_token limit 1 $$;

-- is this call made by somebody who only looks?
create function app.view_asked(p jsonb) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(current_setting('app.view_as', true), '') = '' and (p::text ~ 'view:[0-9a-f]{64}'
    or p ->> 'token' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' and exists (select 1 from app.view_as v where v.ended_at is null and v.ends_at > now()) and (app.view_of_link(p ->> 'token')).view_id is not null) $$;

-- the same call, read only, as the person whose account it is
create function app.view_call(p_name text, p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare v app.view_as; k text; v_hash text := substring(p::text from 'view:([0-9a-f]{64})'); v_mail text; r jsonb; t text; l record; v_link record;
begin
  -- first: from here to the end of this transaction Postgres refuses every write
  perform set_config('transaction_read_only', 'on', true);
  if v_hash is not null then select * into v from app.view_open(v_hash);
  else
    select * into v_link from app.view_of_link(p ->> 'token');
    select * into v from app.view_as x where x.id = v_link.view_id;
    p := jsonb_set(p, '{token}', to_jsonb(v_link.key));
  end if;
  if v.id is null then raise exception 'Your look at this account has ended. Open it again from the client or the company.' using errcode = '42501'; end if;
  perform set_config('app.view_as', v.id::text, true);
  v_mail := case v.kind when 'client' then (select lower(c.email) from public.cleanguys_customers c where c.id = v.subject_id) else (select lower(f.owner_email) from public.cleanguys_fleets f where f.id = v.subject_id) end;
  -- who is asking: the client's email, or the company's. A company's key never stands for a client, nor the other way round
  foreach k in array case v.kind when 'client' then array['email', 'client'] else array['crew_email'] end loop
    if p ->> k = 'view:' || v_hash then p := jsonb_set(p, array[k], to_jsonb(v_mail)); end if;
  end loop;
  begin
    r := public.server(p_name, p);
  exception when read_only_sql_transaction then
    raise exception 'You are looking at this account as an Admin. Nothing can be changed here.' using errcode = 'P0001';
  end;
  perform set_config('app.view_as', '', true);   -- this call is over; the transaction stays read only
  if r is null then return null; end if;
  t := r::text;
  for l in select * from app.view_links(v) loop t := replace(t, l.key, l.shown); end loop;
  -- a key of a page we do not know: it is left out
  for l in select distinct m[1] as whole, m[2] as name, m[3] as val from regexp_matches(t, '("([a-z_]*token[a-z_]*)": "([^"]*)")', 'g') m loop
    if not exists (select 1 from app.view_links(v) x where x.shown = l.val) then t := replace(t, l.whole, '"' || l.name || '": null'); end if;
  end loop;
  -- and so is a private page whose key has no stand-in
  for l in select distinct m[1] as whole, m[2] as val from regexp_matches(t, '(/(?:q|sign|pay|invoice|tip|review|my-request|call|refer|document)/([0-9A-Za-z_-]{30,}))', 'g') m loop
    if not exists (select 1 from app.view_links(v) x where x.shown = l.val) then t := replace(t, l.whole, '/'); end if;
  end loop;
  return t::jsonb;
end $$;

-- the crew's calls find the company by its session; a look has none
select pg_temp.patch_fn('app.sub_of(jsonb)'::regprocedure, $old$  select * into s from app.sub_session$old$, $new$  if p ->> 'session' ~ '^view:' then
    select x.* into f from app.view_open(substr(p ->> 'session', 6)) v join public.cleanguys_fleets x on x.id = v.subject_id
      where v.kind = 'crew' and v.id::text = current_setting('app.view_as', true) and x.status not in ('declined', 'suspended');
    if found then return f; end if;
    raise exception 'Your look at this account has ended. Open it again from the client or the company.' using errcode = '42501';
  end if;
  select * into s from app.sub_session$new$);
-- these three wrote while they read: somebody who only looks reads what is there
select pg_temp.patch_fn('app.customer_for(text, text, text, text, text)'::regprocedure, $old$  if v_id is null then
    insert$old$, $new$  if current_setting('transaction_read_only') = 'on' then return v_id; end if;
  if v_id is null then
    insert$new$);
select pg_temp.patch_fn('app.refer_code(uuid)'::regprocedure, $old$begin
  select refer_code into v$old$, $new$begin
  if current_setting('transaction_read_only') = 'on' then return (select c.refer_code from public.cleanguys_customers c where c.id = p_customer); end if;
  select refer_code into v$new$);
select pg_temp.patch_fn('app.quote_view(jsonb)'::regprocedure, $old$and q.deposit_paid_at is null then q := app.quote_expire(q.id)$old$, $new$and q.deposit_paid_at is null and current_setting('transaction_read_only') = 'off' then q := app.quote_expire(q.id)$new$);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$begin
  case p_name
$old$, $new$begin
  if app.view_asked(p) then return app.view_call(p_name, p); end if;
  case p_name
    when 'view_as_state' then return app.view_as_state(p);
    when 'view_as_end' then return app.view_as_end(p);
$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_read:settings' then$old$, $new$    when 'admin_do:view_as_start' then return app.view_as_start(p_staff, p);
    when 'admin_read:settings' then$new$);

-- the audit log says whom a line is about by name, from the id it holds
create function app.audit_about(p_subject text) returns text
language sql stable set search_path = '' as $$
  select case split_part(p_subject, ':', 1)
      when 'client' then (select coalesce(nullif(btrim(c.name), ''), c.email) from public.cleanguys_customers c where c.id = i.id)
      when 'crew' then (select f.name from public.cleanguys_fleets f where f.id = i.id)
      when 'job' then (select 'job ' || j.job_number from public.cleanguys_jobs j where j.id = i.id)
      when 'quote' then (select 'quote ' || q.number from public.cleanguys_quotes q where q.id = i.id)
      when 'lead' then (select 'lead ' || coalesce(nullif(btrim(l.name), ''), l.email, '') from app.lead l where l.id = i.id)
      when 'partner' then (select r.name from app.referral_partner r where r.id = i.id)
      when 'chat' then (select 'chat LC-' || c.number from app.chat_conversation c where c.id = i.id) when 'text' then 'a text conversation' end
    from (select case when p_subject ~ '^[a-z]+:[0-9a-f]{8}-[0-9a-f-]{27}$' then split_part(p_subject, ':', 2)::uuid end as id) i where i.id is not null $$;
select pg_temp.patch_fn('app.audit_list(jsonb)'::regprocedure, $old$'subject', a.subject)$old$, $new$'subject', coalesce(app.audit_about(a.subject), a.subject))$new$);

revoke all on function app.view_open(text), app.view_name(app.view_as), app.view_as_start(uuid, jsonb), app.view_as_state(jsonb), app.view_as_end(jsonb), app.view_links(app.view_as),
  app.view_of_link(text), app.view_asked(jsonb), app.view_call(text, jsonb), app.audit_about(text) from public, anon, authenticated;
update app.schema_marker set version = 245, applied_at = now();
