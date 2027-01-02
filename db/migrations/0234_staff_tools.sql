-- 0234 The database part of the staff tools (almash REQ-046, REQ-141). One rule for how hot a lead is, read by the leads page, the app and
-- the hub; the hub reads what the person wrote; a waiting chat says the last three messages; live chat is for Admin, Sales and Dispatch.
-- Test: db/tests/72_staff_tools.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- ---------------------------------------------------------------- 1. how hot a lead is (kit sql/lead-heat.sql.tmpl)
-- A lead that is won, lost or closed has no heat. The pinned list of 02_security.sql keeps it off the server role: the functions below call it.
create function app.lead_heat_of(l jsonb, p_now timestamptz default now()) returns jsonb
language sql stable set search_path = pg_catalog, pg_temp as $$
  with x as (
    select (l ->> 'created_at')::timestamptz as made, (l ->> 'last_contact_at')::timestamptz as spoke, coalesce((l ->> 'follow_up_at')::timestamptz <= p_now, false) as due,
           l ->> 'form' as form, l ->> 'source' as source
     where l ->> 'status' in ('new', 'contacted', 'qualified', 'quoted')),
  p as (
    select w.n, w.why from x cross join lateral (values
      (case when due then 40 end, 'contact is due'),
      (case when spoke is not null then null when made > p_now - interval '1 hour' then 35 end, 'just came in'),
      (case when spoke is null and made <= p_now - interval '1 hour' and made > p_now - interval '1 day' then 25 end, 'came in today, no answer yet'),
      (case when spoke is null and made <= p_now - interval '1 day' then 15 end, 'nobody has answered yet'),
      (case when form in ('quote') then 20 end, 'asked for a price'),
      (case when source = 'missed_call' then 20 end, 'called us'),
      (case when nullif(btrim(l ->> 'message'), '') is not null and coalesce(source, '') not in ('unfinished_form', 'phone_box') and coalesce(form, '') not in ('quote') then 10 end, 'wrote to us'),
      (case when nullif(l ->> 'phone', '') is not null then 10 end, 'left a phone number'),
      (case when spoke > p_now - interval '1 day' and not due then -20 end, null),
      (case when l ->> 'in_service_area' = 'false' then -30 end, null),
      (case when form = 'game' then -20 end, null),
      (case when made < p_now - interval '14 days' then -15 end, null)) w(n, why)
     where w.n is not null),
  s as (select greatest(0, coalesce(sum(n), 0))::int as score, coalesce(jsonb_agg(why order by n desc, why) filter (where why is not null), '[]') as why from p)
  select jsonb_build_object('score', score, 'level', case when score >= 45 then 'hot' when score >= 25 then 'warm' else 'cool' end, 'why', why) from s;
$$;
revoke all on function app.lead_heat_of(jsonb, timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.lead_row(app.lead)'::regprocedure, $o$'follow_up_at', l.follow_up_at,$o$, $n$'follow_up_at', l.follow_up_at, 'heat', app.lead_heat_of(to_jsonb(l)),$n$);
-- the hottest first, then the newest; ordered before the list is cut, so an old hot lead is never left out
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $o$jsonb_agg(app.lead_row(l) order by l.created_at desc), '[]'::jsonb) from (
    select * from app.lead l$o$, $n$jsonb_agg(app.lead_row(l.row_of) order by l.heat desc, (l.row_of).created_at desc), '[]'::jsonb) from (
    select l as row_of, (app.lead_heat_of(to_jsonb(l)) ->> 'score')::integer as heat from app.lead l$n$);
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, $o$order by l.created_at desc limit$o$, $n$order by heat desc, l.created_at desc limit$n$);

-- ---------------------------------------------------------------- 2. the hub reads what the person wrote
-- Their own words on one line, at most 500 characters; without any, what they asked for; null when neither is known.
create function app.lead_words(l app.lead) returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select left(coalesce(nullif(btrim(regexp_replace(l.message, '\s+', ' ', 'g')), ''),
    (select case when l.form = 'quote' then 'Asked for ' else 'Looked at ' end || w.service || coalesce(' in ' || nullif(btrim(l.city), ''), '') || coalesce(', ' || to_char(w.day, 'FMMonth FMDD, YYYY'), '')
       from (select coalesce((select app.name_list(app.service_names(q.service_slugs)) from app.quote_request q where q.lead_id = l.id order by q.created_at desc limit 1), (select s.name from app.service s where s.slug = l.service_slug)) as service,
                    (select q.preferred_date from app.quote_request q where q.lead_id = l.id order by q.created_at desc limit 1) as day) w)), 500) $$;
revoke all on function app.lead_words(app.lead) from public, anon, authenticated;
select pg_temp.patch_fn('app.api_leads(jsonb)'::regprocedure, $o$'url', '/staff/leads/' || l.id::text)$o$, $n$'url', '/staff/leads/' || l.id::text, 'message', app.lead_words(l), 'heat', (app.lead_heat_of(to_jsonb(l)) ->> 'score')::integer)$n$);
select pg_temp.patch_fn('app.api_leads(jsonb)'::regprocedure, $o$from (select * from app.lead l$o$, $n$from (select l.* from app.lead l$n$);
select pg_temp.patch_fn('app.api_lead(jsonb)'::regprocedure, $o$'email', l.email, 'phone', l.phone,$o$, $n$'message', app.lead_words(l), 'heat', (app.lead_heat_of(to_jsonb(l)) ->> 'score')::integer, 'email', l.email, 'phone', l.phone,$n$);
-- the note of a job is the client's own; a visit to put something right carries the words of the team
select pg_temp.patch_fn('app.api_orders(jsonb)'::regprocedure, $o$'url', '/admin/jobs/' || j.id::text)$o$, $n$'url', '/admin/jobs/' || j.id::text,
      'message', case when j.redo_of is null then left(nullif(btrim(regexp_replace(j.notes, '\s+', ' ', 'g')), ''), 500) end)$n$);

-- ---------------------------------------------------------------- 3. a waiting chat says the last three messages (kit sql/reply-words-all.sql.tmpl)
create or replace function app.reply_todo_words() returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  with w as (
    select t.id, '/staff/chat?c=' || c.ref as url, 'They wrote: ' || nullif(case when length(m.body) > 400 then left(m.body, 397) || '...' else m.body end, '') as detail
      from app.todo t
      cross join lateral (select case when split_part(t.source, ':', 3) ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then split_part(t.source, ':', 3)::uuid end as ref) c
      left join lateral (select string_agg(y.body, ' / ' order by y.id) as body
                           from (select x.id, x.at as created_at, max(x.at) over () as last, btrim(regexp_replace(x.body, '\s+', ' ', 'g')) as body from app.chat_message x
                                  where x.conversation_id = c.ref and x.sender = 'visitor' order by x.id desc limit 3) y
                          where y.body <> '' and y.created_at > y.last - interval '1 day') m on true
     where t.done_at is null and t.source like 'reply_unanswered:chat:%' and c.ref is not null
       -- a To do that others were joined into keeps its own words
       and coalesce(jsonb_array_length(nullif(to_jsonb(t) -> 'merged', 'null')), 0) = 0)
  update app.todo t set url = w.url, detail = coalesce(w.detail, t.detail) from w
   where t.id = w.id and (t.url is distinct from w.url or (w.detail is not null and t.detail is distinct from w.detail));
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- 4. live chat holds visitors' contact details: Admin, Sales and Dispatch
-- The same roles as mayChat in src/features/staff/menu.ts. Finance is not called to a chat it may not open.
select pg_temp.patch_fn('app.chat_staff_ok(uuid)'::regprocedure, $o$s.suspended_at is null)$o$, $n$s.suspended_at is null and (s.owner or s.role in ('admin', 'sales', 'dispatch')))$n$);
select pg_temp.patch_fn('app.chat_alert(uuid,bigint)'::regprocedure, $o$where s.active and s.suspended_at is null and not$o$, $n$where app.chat_staff_ok(s.id) and not$n$);

update app.schema_marker set version = 234, applied_at = now();
