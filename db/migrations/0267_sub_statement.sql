-- 0267_sub_statement: each crew company gets a monthly statement from its finished jobs: every line once, what is carried forward and what clients have
-- not paid yet. It is a draft until Finance approves it; then the company sees it and gets the email. See docs/changes/2027-01-02-0267_sub_statement.md.
-- old and new text in pairs; every old text has to be there, so a change of another migration is never written over
create function pg_temp.patch_fn(p_sig regprocedure, variadic p_pairs text[]) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  for k in 1 .. cardinality(p_pairs) / 2 loop
    if position(p_pairs[2 * k - 1] in d) = 0 then
      raise exception 'the text to change was not found in %: %', p_sig, left(p_pairs[2 * k - 1], 120);
    end if;
    d := replace(d, p_pairs[2 * k - 1], p_pairs[2 * k]);
  end loop;
  execute d;
end $$;

insert into app.settings (key, value, section, label, hint) values
  ('statements_on', 'true', 'subcontractors', 'Draft a monthly statement for each crew company', 'A draft goes to Finance only. The company sees it after Finance approves it.'),
  ('statement_day', '3', 'subcontractors', 'Draft the statements on this day of the month', '1 to 28. It is for the month before.');
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('subcontractor_statement_ready', 'crew', 'transactional', 'Your monthly statement is ready', 'Finance approves the monthly statement of a crew company');

create sequence app.sub_statement_number start 1001;
revoke all on sequence app.sub_statement_number from public, anon, authenticated, service_role;
create table app.sub_statement (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  fleet_id uuid not null references public.cleanguys_fleets(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  opening_cents bigint not null default 0, earned_cents bigint not null default 0, tips_cents bigint not null default 0, paid_cents bigint not null default 0, closing_cents bigint not null default 0,
  uncollected_cents bigint not null default 0,
  pending jsonb not null default '[]',
  note text,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  made_at timestamptz not null default now(),
  approved_at timestamptz, approved_by uuid references app.staff(id) on delete set null,
  unique (fleet_id, month),
  check (closing_cents = opening_cents + earned_cents + tips_cents - paid_cents)
);
create index sub_statement_by on app.sub_statement (approved_by);
-- cents: plus is owed to the company, minus went out to it. before: from before its first statement, shown as one amount brought forward
create table app.sub_statement_line (
  id bigint generated always as identity primary key,
  statement_id uuid not null references app.sub_statement(id) on delete cascade,
  kind text not null check (kind in ('job', 'job_back', 'tip', 'tip_back', 'payout', 'payout_back')), -- _back: the line of before is put right
  ref_id uuid not null,
  label text not null, day date not null, cents bigint not null,
  before boolean not null default false,
  client_open boolean not null default false
);
create index sub_statement_line_of on app.sub_statement_line (statement_id);
create unique index sub_statement_line_once on app.sub_statement_line (kind, ref_id) where kind in ('job', 'tip', 'payout');
create index sub_statement_line_back on app.sub_statement_line (ref_id) where kind in ('job_back', 'tip_back', 'payout_back');
alter table app.sub_statement enable row level security;
alter table app.sub_statement_line enable row level security;
revoke all on app.sub_statement, app.sub_statement_line from public, anon, authenticated, service_role;
comment on table app.sub_statement is 'The monthly statement of a crew company. A draft can be worked out again; an approved one never changes, later news is on the next one.';

/* Has the client of a finished job paid all of it? */
create function app.job_client_open(p_job uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from public.cleanguys_jobs j where j.id = p_job and j.status in ('completed', 'invoiced') and (app.job_money(j.id) ->> 'balance_cents')::bigint > 0) $$;

/* Everything between us and a company that is on no statement yet, up to a day. What the crew earns was settled by the one payout rule when the job ended.
   A job, tip or payout gets one line of its own. When it changes after that (a payout cancelled, a tip split again, a transfer that came back), a second line
   puts right the difference between what it is now and what the statements said, so all lines together are always what is true. */
create function app.statement_events(p_fleet uuid, p_to date) returns table (kind text, ref_id uuid, label text, day date, cents bigint, client_open boolean)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with said as (select replace(l.kind, '_back', '') as kind, l.ref_id, sum(l.cents)::bigint as cents, (array_agg(l.label order by l.id))[1] as label
      from app.sub_statement_line l join app.sub_statement x on x.id = l.statement_id where x.fleet_id = p_fleet group by 1, 2),
  -- net: what it is worth today, with what came back
  is_now as (
    select 'job' as kind, s.id as ref_id, 'Job ' || j.job_number || ', ' || app.services_of(j.quote_id, j.service_type) as label, (s.decided_at at time zone 'America/Toronto')::date as day, s.payout_cents::bigint as cents, s.payout_cents::bigint as net, s.decided_at as moved_at, j.id as job_id
      from app.sub_payout s join public.cleanguys_jobs j on j.id = s.job_id where s.fleet_id = p_fleet and s.status = 'approved' and s.payout_cents > 0
    union all
    select 'tip', t.id, 'Tip, job ' || j.job_number, (x.paid_at at time zone 'America/Toronto')::date, t.cents::bigint, t.cents::bigint, null, null
      from app.tip_share t join app.tip x on x.id = t.tip_id join public.cleanguys_jobs j on j.id = x.job_id where t.fleet_id = p_fleet and t.kind = 'crew' and x.status = 'paid' and t.cents > 0
    union all
    select 'payout', o.id, 'Paid to you, ' || o.reference, (coalesce(o.sent_at, o.updated_at) at time zone 'America/Toronto')::date, -o.amount_cents, o.reversed_cents - o.amount_cents, o.updated_at, null from app.payout o where o.party_id = p_fleet and o.status in ('sent', 'reversed')),
  found as (
    select n.kind, n.ref_id, n.label, n.day, n.cents, n.job_id from is_now n where not exists (select 1 from said d where d.kind = n.kind and d.ref_id = n.ref_id)
    union all
    select 'payout_back', n.ref_id, replace(n.label, 'Paid to you', 'Came back from the bank'), (n.moved_at at time zone 'America/Toronto')::date, n.net - n.cents, null from is_now n where n.net <> n.cents and not exists (select 1 from said d where d.kind = n.kind and d.ref_id = n.ref_id)
    union all
    select d.kind || '_back', d.ref_id, case when d.kind = 'payout' and coalesce(n.net, 0) > d.cents then case when n.ref_id is null then 'Not sent after all, ' else 'Came back from the bank, ' end || substr(d.label, 14)
          when d.kind = 'payout' then 'Sent again, ' || substr(d.label, 14) when coalesce(n.net, 0) < d.cents then 'Taken back: ' || d.label else 'Put back: ' || d.label end,
        -- a tip keeps no time of its change: it goes with the month that is worked out, like the share that came in its place
        (coalesce(n.moved_at, case d.kind when 'job' then (select s.decided_at from app.sub_payout s where s.id = d.ref_id) when 'payout' then (select o.updated_at from app.payout o where o.id = d.ref_id) end, least(now(), (p_to + time '12:00') at time zone 'America/Toronto')) at time zone 'America/Toronto')::date,
        coalesce(n.net, 0) - d.cents, null
      from said d left join is_now n on n.kind = d.kind and n.ref_id = d.ref_id where coalesce(n.net, 0) <> d.cents)
  select f.kind, f.ref_id, f.label, f.day, f.cents, coalesce(app.job_client_open(f.job_id), false) from found f where f.day <= p_to and f.cents <> 0 $$;

/* Works a draft out from nothing: its lines go back first, so each is counted once. Only the newest statement of a company can be a draft. */
create function app.statement_work(p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sub_statement; v_prev app.sub_statement; v_end date;
begin
  select * into s from app.sub_statement where id = p_id for update;
  v_end := (s.month + interval '1 month')::date - 1;
  select * into v_prev from app.sub_statement where fleet_id = s.fleet_id and month < s.month order by month desc limit 1;
  delete from app.sub_statement_line where statement_id = s.id;
  insert into app.sub_statement_line (statement_id, kind, ref_id, label, day, cents, before, client_open)
  select s.id, e.kind, e.ref_id, e.label, e.day, e.cents, v_prev.id is null and e.day < s.month, e.client_open from app.statement_events(s.fleet_id, v_end) e;
  with l as (select coalesce(sum(cents) filter (where before), 0) as opening, coalesce(sum(cents) filter (where not before and kind in ('job', 'job_back')), 0) as earned, coalesce(sum(cents) filter (where not before and kind in ('tip', 'tip_back')), 0) as tips, -coalesce(sum(cents) filter (where not before and kind in ('payout', 'payout_back')), 0) as paid from app.sub_statement_line where statement_id = s.id)
  update app.sub_statement x set opening_cents = coalesce(v_prev.closing_cents, l.opening), earned_cents = l.earned, tips_cents = l.tips, paid_cents = l.paid, closing_cents = coalesce(v_prev.closing_cents, l.opening) + l.earned + l.tips - l.paid, made_at = now(),
    -- finished jobs whose pay is not approved yet: shown, never counted
    pending = (select coalesce(jsonb_agg(jsonb_build_object('label', 'Job ' || j.job_number || ', ' || app.services_of(j.quote_id, j.service_type), 'cents', p.payout_cents, 'client_open', app.job_client_open(j.id)) order by p.created_at, j.job_number), '[]'::jsonb)
      from app.sub_payout p join public.cleanguys_jobs j on j.id = p.job_id where p.fleet_id = s.fleet_id and p.status in ('waiting', 'held') and (coalesce(j.sub_done_at, p.created_at) at time zone 'America/Toronto')::date <= v_end)
   from l where x.id = s.id;
  -- what clients have not paid yet, in the company's own pay. We never show the client's price
  update app.sub_statement x set uncollected_cents = (select coalesce(sum(l.cents), 0) from app.sub_statement_line l where l.statement_id = x.id and l.kind = 'job' and not l.before and l.client_open) + (select coalesce(sum((e ->> 'cents')::bigint), 0) from jsonb_array_elements(x.pending) e where (e ->> 'client_open')::boolean) where x.id = s.id;
end $$;

/* Once a month: a draft for every company with something to show. A draft of the month before that nobody approved holds its place. */
create function app.job_statements() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f record; v_today date := (now() at time zone 'America/Toronto')::date; v_month date := (date_trunc('month', v_today) - interval '1 month')::date; v_id uuid; n integer := 0;
begin
  if not app.setting_bool('statements_on', true) or extract(day from v_today) < least(greatest(app.setting_int('statement_day', 3), 1), 28) then return jsonb_build_object('made', 0); end if;
  for f in select c.id from public.cleanguys_fleets c where not c.is_cleanguys and not exists (select 1 from app.sub_statement s where s.fleet_id = c.id and s.month >= v_month) order by c.id loop
    v_id := app.statement_make(f.id, v_month);
    if v_id is not null then n := n + 1; end if;
  end loop;
  if n > 0 then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values ('Approve the statements of ' || to_char(v_month, 'FMMonth YYYY') || ' for ' || n || case when n = 1 then ' crew company' else ' crew companies' end, 'They are drafts. A company sees its statement after you approve it.', 2, 'statements:' || v_month, 'statements', 'finance', now() + interval '3 days', v_today + 3, '/staff/statements?month=' || v_month);
    perform app.live_bump(array['statements', 'todos']);
  end if;
  return jsonb_build_object('made', n);
end $$;
create function app.statement_make(p_fleet uuid, p_month date) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_id uuid; s app.sub_statement;
begin
  perform pg_advisory_xact_lock(hashtextextended('statement:' || p_fleet, 0));
  if exists (select 1 from app.sub_statement where fleet_id = p_fleet and month >= p_month) then return null; end if;
  insert into app.sub_statement (number, fleet_id, month) values ('new ' || gen_random_uuid(), p_fleet, p_month) returning id into v_id;
  perform app.statement_work(v_id);
  select * into s from app.sub_statement where id = v_id;
  -- nothing owed, nothing moved, nothing waiting: no statement
  if s.opening_cents = 0 and s.closing_cents = 0 and s.pending = '[]' and not exists (select 1 from app.sub_statement_line where statement_id = v_id) then delete from app.sub_statement where id = v_id; return null; end if;
  -- only now it takes its number, so none is missing in the row
  update app.sub_statement set number = 'CG-S-' || nextval('app.sub_statement_number') where id = v_id;
  return v_id;
end $$;

/* Finance reads the draft again with today's facts, and approves exactly the figures on the screen. */
create function app.statement_redo(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sub_statement;
begin
  select * into s from app.sub_statement where id = nullif(p ->> 'id', '')::uuid for update;
  if s.id is null then raise exception 'That statement was not found.' using errcode = 'P0001'; end if;
  if s.status <> 'draft' then raise exception 'This statement is approved and stays as it is. Later changes come on the next one.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sub_statement where fleet_id = s.fleet_id and month > s.month) then raise exception 'There is a later statement for this company, so this one stays as it is.' using errcode = 'P0001'; end if;
  perform app.statement_work(s.id);
  perform app.live_bump(array['statements']);
  select * into s from app.sub_statement where id = s.id;
  return jsonb_build_object('ok', true, 'closing_cents', s.closing_cents);
end $$;
create function app.statement_approve(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s app.sub_statement; v_note text := nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''); v_month text;
begin
  select * into s from app.sub_statement where id = nullif(p ->> 'id', '')::uuid for update;
  if s.id is null then raise exception 'That statement was not found.' using errcode = 'P0001'; end if;
  if s.status = 'approved' then raise exception 'This statement is already approved.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sub_statement where fleet_id = s.fleet_id and month < s.month and status = 'draft') then raise exception 'Approve the earlier statement of this company first.' using errcode = 'P0001'; end if;
  if v_note is not null then perform app.contact_out_check(v_note, null); end if;
  if not exists (select 1 from app.sub_statement where fleet_id = s.fleet_id and month > s.month) then perform app.statement_work(s.id); end if;
  select * into s from app.sub_statement where id = s.id;
  if s.closing_cents::text is distinct from p ->> 'closing_cents' then
    perform app.live_bump(array['statements']);
    return jsonb_build_object('ok', false, 'changed', true, 'message', 'The figures changed since you opened it: it now ends at ' || app.money(s.closing_cents) || '. Look at it again, then approve it.'); end if;
  v_month := to_char(s.month, 'FMMonth YYYY');
  update app.sub_statement set status = 'approved', approved_at = now(), approved_by = app.actor(), note = v_note where id = s.id;
  if not exists (select 1 from app.sub_statement where status = 'draft' and month = s.month) then update app.todo set done_at = now(), closed_by = 'rule' where source = 'statements:' || s.month and done_at is null; end if;
  perform app.sub_tell(s.fleet_id, 'subcontractor_statement_ready', 'Your statement for ' || v_month || ' is ready', '/statements', jsonb_strip_nulls(jsonb_build_object('number', s.number, 'month', v_month, 'earned', app.money(s.earned_cents + s.tips_cents), 'paid', app.money(s.paid_cents), 'left', app.money(s.closing_cents), 'note', v_note)), s.id::text);
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'statement.approve', s.number, jsonb_build_object('statement_id', s.id, 'closing_cents', s.closing_cents));
  insert into app.activity (kind, summary, url) values ('payout', 'Statement ' || s.number || ' for ' || v_month || ' approved', '/staff/statements?on=' || s.id);
  perform app.live_bump(array['statements', 'todos', 'activity', 'sub:' || s.fleet_id::text]);
  return jsonb_build_object('ok', true, 'number', s.number);
end $$;

create function app.statement_json(s app.sub_statement) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('id', s.id, 'number', s.number, 'month', s.month, 'status', s.status, 'company', (select f.name from public.cleanguys_fleets f where f.id = s.fleet_id), 'opening_cents', s.opening_cents, 'earned_cents', s.earned_cents, 'tips_cents', s.tips_cents, 'paid_cents', s.paid_cents,
    'closing_cents', s.closing_cents, 'uncollected_cents', s.uncollected_cents, 'pending', s.pending, 'note', s.note, 'made_at', s.made_at, 'approved_at', s.approved_at,
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('kind', l.kind, 'label', l.label, 'day', l.day, 'cents', l.cents, 'client_open', l.client_open) order by l.day, l.id), '[]'::jsonb) from app.sub_statement_line l where l.statement_id = s.id and not l.before)) $$;
create function app.statements_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('statements_on', true), 'day', app.setting_int('statement_day', 3), 'months', (select coalesce(jsonb_agg(m order by m desc), '[]'::jsonb) from (select distinct month as m from app.sub_statement) x),
    'statements', (select coalesce(jsonb_agg(app.statement_json(s) || jsonb_build_object('approved_by', (select t.name from app.staff t where t.id = s.approved_by), 'fleet_id', s.fleet_id) order by (s.status = 'draft') desc, s.month desc, s.number), '[]'::jsonb)
      from (select * from app.sub_statement y where coalesce(p ->> 'month', '') !~ '^\d{4}-\d{2}-01$' or y.month = (p ->> 'month')::date or y.id::text = p ->> 'on' order by y.month desc, y.number limit 300) s)) $$;
/* The company's own, only the approved ones. */
create function app.sub_statements(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  return (select coalesce(jsonb_agg(app.statement_json(s) order by s.month desc), '[]'::jsonb) from app.sub_statement s where s.fleet_id = f.id and s.status = 'approved');
end $$;
/* One statement as a paper. The company needs its session and only gets its own approved one; staff come through the door. */
create function app.statement_paper_of(s app.sub_statement) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('kind', 'statement', 'number', s.number, 'status', s.status, 'at', coalesce(s.approved_at, s.made_at), 'job_number', null, 'service', '', 'month', to_char(s.month, 'FMMonth YYYY'), 'name', f.name, 'address', null,
    'lines', jsonb_build_array(jsonb_build_array('Brought forward', s.opening_cents)) || (select coalesce(jsonb_agg(jsonb_build_array(to_char(l.day, 'FMMonth FMDD') || ': ' || l.label || case when l.client_open then ' (the client has not paid us yet)' else '' end, l.cents) order by l.day, l.id), '[]'::jsonb) from app.sub_statement_line l where l.statement_id = s.id and not l.before),
    'totals', jsonb_build_array(jsonb_build_array('Brought forward', s.opening_cents), jsonb_build_array('Jobs', s.earned_cents), jsonb_build_array('Tips', s.tips_cents), jsonb_build_array('Paid to you', -s.paid_cents), jsonb_build_array('Carried forward', s.closing_cents)),
    'note', nullif(concat_ws(E'\n', case when s.status = 'draft' then 'Draft. Not approved yet.' end, s.note, case when s.pending <> '[]' then 'Finished and still being checked, not counted above: ' || (select string_agg((e ->> 'label') || ' ' || app.money((e ->> 'cents')::bigint), '; ') from jsonb_array_elements(s.pending) e) end,
      case when s.uncollected_cents > 0 then 'Of your pay, ' || app.money(s.uncollected_cents) || ' is for jobs the client has not paid us for yet.' end), ''),
    'from', jsonb_build_object('name', coalesce(nullif(app.setting_text('legal_name'), ''), app.setting_text('business_name')), 'address', app.setting_text('mailing_address'), 'phone', app.setting_text('support_phone'), 'email', app.setting_text('support_email'), 'hst', app.setting_text('hst_number')))
    from public.cleanguys_fleets f where f.id = s.fleet_id $$;
create function app.sub_statement_paper(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p);
begin
  return (select app.statement_paper_of(s) from app.sub_statement s where s.id::text = p ->> 'id' and s.fleet_id = f.id and s.status = 'approved');
end $$;
create function app.staff_statement_paper(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.statement_paper_of(s) from app.sub_statement s where s.id::text = p ->> 'id' $$;

select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $o$    when 'subcontractor_tip' then$o$, $n$    when 'subcontractor_statement_ready' then 'Your monthly statement is ready'
    when 'subcontractor_tip' then$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_read:invoices_any' then$old$, $new$    when 'staff_read:statements' then perform app.require_role('finance'); return app.statements_list(p);
    when 'staff_read:statement_paper' then perform app.require_role('finance'); return app.staff_statement_paper(p);
    when 'staff_do:statement_redo' then perform app.require_role('finance'); return app.statement_redo(p);
    when 'staff_do:statement_approve' then perform app.require_role('finance'); return app.statement_approve(p);
    when 'staff_read:invoices_any' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'invoice_paper' then$old$, $new$    when 'job_statements' then return app.job_statements();
    when 'sub_statements' then return app.sub_statements(p);
    when 'sub_statement_paper' then return app.sub_statement_paper(p);
    when 'invoice_paper' then$new$);
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'statement\_%' or p.proname in ('statements_list', 'job_statements', 'job_client_open', 'sub_statements', 'sub_statement_paper', 'staff_statement_paper')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 267, applied_at = now();
