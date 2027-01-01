-- 0226 Six gaps closed (REQ-150): money that came in twice makes one Finance To do; a client can say what is wrong while the crew is at
-- work; a sign-in from a new device is told by email; what staff write to a client carries no address or number of somebody else;
-- Unanswered also lists chats, problems and crew messages.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_gaps_jan1.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. paid twice, or too much
-- MONEY RULE. This only tells Finance. It sends no money, and a payment is booked whether or not it works.
-- What came in above the price and has not gone back. A lower price has its own refund (app.job_credit) and is not counted twice. A
-- card refund counts from the first To do about it on, or else from the last payment: a refund made for another reason before that is not it.
-- Worked example: the price is $1,130.00. $282.50 deposit, $847.50 by card and $847.50 by e-Transfer came in: $847.50 too much. Sent back: 0.
create function app.job_paid_over(p_job uuid) returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with refs as (select app.job_refs(p_job) r),
  m as (select app.job_money(p_job) m),
  since as (select coalesce((select min(t.created_at) from app.todo t where t.job_id = p_job and t.kind = 'paid_over'),
    (select max(y.created_at) from app.payment y, refs where y.reference = any (refs.r) and y.kind in ('charge', 'manual') and y.status = 'succeeded')) at),
  back as (select coalesce((select sum(y.amount_cents) from app.payment y, refs, since where y.reference = any (refs.r) and y.kind = 'refund' and y.status = 'succeeded' and y.refund_id not like 'hand:%' and y.created_at >= since.at), 0)
    - coalesce((select sum(a.amount_cents) from app.refund_ask a, since where a.job_id = p_job and a.kind = 'price' and a.status = 'done' and a.decided_at >= since.at), 0) c)
  select case when j.status = 'cancelled' or (m.m ->> 'total_cents')::integer <= 0 then 0
    else greatest(-(m.m ->> 'balance_cents')::integer - app.job_credit(p_job)
      - coalesce((select sum(a.amount_cents) from app.refund_ask a where a.job_id = p_job and a.kind = 'price' and a.status = 'declined'), 0)
      - greatest(back.c, 0), 0) end::integer
  from public.cleanguys_jobs j, m, back where j.id = p_job $$;

-- One open To do a job. It follows the amount and closes when the money went back or the price took it in. One a person closed
-- (the client keeps it as credit) stays closed until more comes in.
create function app.job_paid_over_sync(p_job uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_over integer; t app.todo; v_num text; v_title text; v_key text := 'paid_over:' || p_job || ':';
begin
  if p_job is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('paid_over:' || p_job, 0));
  v_over := coalesce(app.job_paid_over(p_job), 0);
  select * into t from app.todo where job_id = p_job and kind = 'paid_over' order by (done_at is null) desc, created_at desc, id limit 1;
  if v_over = 0 or exists (select 1 from app.todo x where x.job_id = p_job and x.kind = 'paid_over' and x.done_at is not null and x.closed_by is distinct from 'rule' and split_part(x.source, ':', 3)::integer >= v_over) then
    if t.id is not null and t.done_at is null then
      update app.todo set done_at = now(), closed_by = 'rule' where id = t.id;
      perform app.live_bump(array['todos', 'jobs']);
    end if;
    return;
  end if;
  select job_number into v_num from public.cleanguys_jobs where id = p_job;
  v_title := app.money(v_over) || ' too much was paid on ' || v_num || ': give it back or credit it';
  if t.id is not null and t.done_at is null then
    if t.source = v_key || v_over then return; end if;
    update app.todo set title = v_title, source = v_key || v_over where id = t.id;
  else
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
    values (v_title, 'More money came in than the job costs. On the job: choose the card payment and press Refund, or send it back by hand and press I gave back. The client wants to keep it for the next job? Write a note on the job, then close this.',
      1, v_key || v_over, 'paid_over', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, p_job, '/staff/jobs/' || p_job);
  end if;
  perform app.live_bump(array['todos', 'jobs']);
end $$;

-- After every booking of money, in the same transaction: looked at once all its rows are in. A fault here never stops a payment.
create function app.paid_over_watch() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n jsonb := to_jsonb(new); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  if tg_table_name = 'payment' then
    if o is not null and (select bool_and(n -> k is not distinct from o -> k) from unnest(array['status', 'amount_cents', 'captured_cents', 'refunded_cents', 'reference']) k) then return null; end if;
    perform app.job_paid_over_sync(app.job_of_ref(n ->> 'reference'));
    if o ->> 'reference' is distinct from n ->> 'reference' and o is not null then perform app.job_paid_over_sync(app.job_of_ref(o ->> 'reference')); end if;
  elsif tg_table_name = 'cleanguys_jobs' then
    if (select bool_and(n -> k is not distinct from o -> k) from unnest(array['status', 'paid_outside_cents', 'quoted_amount_cad', 'final_amount_cad']) k) then return null; end if;
    perform app.job_paid_over_sync((n ->> 'id')::uuid);
  else
    perform app.job_paid_over_sync((n ->> 'job_id')::uuid);
  end if;
  return null;
exception when others then
  raise warning 'paid_over: % on % %', sqlerrm, tg_table_name, n ->> 'id';
  return null;
end $$;
create constraint trigger payment_paid_over after insert or update on app.payment deferrable initially deferred for each row execute function app.paid_over_watch();
create constraint trigger job_charge_paid_over after insert or update on app.job_charge deferrable initially deferred for each row execute function app.paid_over_watch();
create constraint trigger refund_ask_paid_over after update on app.refund_ask deferrable initially deferred for each row execute function app.paid_over_watch();
create constraint trigger job_paid_over after update on public.cleanguys_jobs deferrable initially deferred for each row execute function app.paid_over_watch();

-- "I gave it back" on the job also records this money: no more than was paid by hand and is still held, and none that a card refund on its way sends
select pg_temp.patch_fn('app.job_hand_back(uuid)'::regprocedure, $old$  select greatest(app.job_credit(p_job) - coalesce((select sum(amount_cents) from app.refund_ask where job_id = p_job and kind = 'price' and status = 'waiting'), 0), 0)::integer
    where$old$, $new$  select (c.price + greatest(least(app.job_paid_over(p_job) - c.going, c.held - c.price), 0))::integer from (
    select greatest(app.job_credit(p_job) - coalesce((select sum(amount_cents) from app.refund_ask where job_id = p_job and kind = 'price' and status = 'waiting'), 0), 0) price,
      coalesce((select sum(amount_cents) from app.refund_ask where job_id = p_job and kind <> 'price' and status in ('waiting', 'approved')), 0) going,
      coalesce((select sum(greatest(app.refund_left(y.id) - app.payment_tip_cents(y.id), 0)) from app.payment y where y.reference = any (app.job_refs(p_job)) and y.kind = 'manual' and y.method <> 'gift_card' and y.status = 'succeeded'), 0) held) c
    where$new$);

-- jobs with a payment in the last 30 days are looked at once
do $$
declare r record;
begin
  for r in select distinct app.job_of_ref(y.reference) id from app.payment y where y.kind in ('charge', 'manual') and y.status = 'succeeded' and y.created_at > now() - interval '30 days' loop
    begin perform app.job_paid_over_sync(r.id); exception when others then raise warning 'paid_over: % on job %', sqlerrm, r.id; end;
  end loop;
end $$;

-- ------------------------------------------------------------------ 2. a problem while the crew is at work
create function app.job_running(j public.cleanguys_jobs) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select j.status = 'in_progress' or j.status in ('scheduled', 'assigned', 'en_route') and j.scheduled_date = (now() at time zone 'America/Toronto')::date
    and (j.status = 'en_route' or coalesce(j.scheduled_time_start, '00:00') <= (now() at time zone 'America/Toronto')::time) $$;
select pg_temp.patch_fn('app.problem_until(public.cleanguys_jobs)'::regprocedure, $old$app.setting_int('problem_report_days', 14) end$old$,
  $new$app.setting_int('problem_report_days', 14) when app.job_running(j) and app.setting_int('problem_report_days', 14) > 0 then (now() at time zone 'America/Toronto')::date end$new$);
select pg_temp.patch_fn('app.client_job_more(jsonb)'::regprocedure, $old$    'photos_max',$old$, $new$    'running', app.job_running(j),
    'photos_max',$new$);

select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, 'v_first text;', 'v_first text; v_run boolean; v_what text;');
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, 'You can report a problem here once the job is done. Before that, call us.', 'You can report a problem here while the crew is at work and once the job is done. Before that, call us.');
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$  if coalesce(p ->> 'kind', '') not in ('missed', 'quality', 'damage', 'other') then$old$,
  $new$  v_run := app.job_running(j);
  if coalesce(p ->> 'kind', '') not in ('missed', 'quality', 'damage', 'other') and not (v_run and p ->> 'kind' = 'safety') then$new$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$  values ('Answer the client on job ' || j.job_number || ': ' || case i.kind when 'missed' then 'something was missed' when 'damage' then 'something was damaged' when 'quality' then 'not clean enough' else 'a problem' end, left(i.body, 200), 1, 'client', 'job_issue', 'dispatch', now() + interval '4 hours',$old$,
  $new$  values (case when v_run then 'Call the client now, the crew is at work on job ' else 'Answer the client on job ' end || j.job_number || ': ' || v_what, left(i.body, 200), 1, 'client', 'job_issue', 'dispatch', now() + case when v_run then interval '15 minutes' else interval '4 hours' end,$new$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$  insert into app.todo ($old$,
  $new$  v_what := case i.kind when 'missed' then 'something was missed' when 'damage' then 'something was damaged' when 'quality' then 'not clean enough' when 'safety' then 'something is not safe' else 'a problem' end;
  insert into app.todo ($new$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$'The client reports a problem on job ' || j.job_number,$old$,
  $new$case when v_run then 'Right now: the client reports a problem on job ' else 'The client reports a problem on job ' end || j.job_number,$new$);
-- the crew on the job hears that something is wrong and that Dispatch calls; the client's own words stay with us
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$'photos', cardinality(i.photo_keys)), 'client_problem_received:' || i.id);$old$,
  $new$'photos', cardinality(i.photo_keys), 'running', v_run), 'client_problem_received:' || i.id);
  if v_run and j.fleet_id is not null then
    perform app.sub_tell(j.fleet_id, 'subcontractor_client_problem', 'The client reports a problem on job ' || j.job_number, '/jobs/' || j.id, jsonb_build_object('job_number', j.job_number, 'about', v_what), i.id::text);
  end if;$new$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$  return jsonb_build_object('ok', true, 'id', i.id);$old$,
  $new$  return jsonb_build_object('ok', true, 'id', i.id, 'message', case when v_run then 'Thank you. Our dispatch team has it now and the crew was told. If anyone is hurt or in danger, call 911 first. If it cannot wait, call us.'
    else 'Thank you. Our dispatch team looks at it and answers by email within one business day.' end);$new$);
select pg_temp.patch_fn('app.client_problem_add(jsonb)'::regprocedure, $old$'Thank you. Our dispatch team has it now and the crew was told. If$old$, $new$'Thank you. Our dispatch team has it now' || case when j.fleet_id is not null then ' and the crew was told' else '' end || '. If$new$);
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('subcontractor_client_problem', 'crew', 'transactional', 'The client reports a problem during the job', 'A client reports a problem while the crew is at work.');
select pg_temp.patch_fn('app.push_title(text)'::regprocedure, $old$    when 'subcontractor_damage_claim'$old$, $new$    when 'subcontractor_client_problem' then 'A problem on your job'
    when 'subcontractor_damage_claim'$new$);

-- ------------------------------------------------------------------ 3. a sign-in from a new device
-- The devices an account signed in from, as a hash. The first one is only kept; each later new one is told by email.
create table app.known_device (
  who      text not null check (length(who) between 3 and 300),
  device   text not null check (length(device) <= 64),
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  primary key (who, device)
);
alter table app.known_device enable row level security;
revoke all on app.known_device from public, anon, authenticated, service_role;
comment on table app.known_device is 'Devices a client or a crew signed in from (a hash), for the email about a new one. Not used for a year: gone.';

-- It never stops a sign-in. At most 3 emails a day for one account.
create function app.sign_in_seen(p_who text, p_email text, p_name text, p_device text, p_label text, p_url text) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_dev text := case when length(coalesce(p_device, '')) >= 8 then encode(sha256(convert_to(p_device, 'UTF8')), 'hex') else 'unknown' end; v_known boolean; v_new boolean;
  v_label text := coalesce(nullif(left(btrim(regexp_replace(coalesce(p_label, ''), '[^A-Za-z0-9 .,()-]', '', 'g')), 60), ''), 'a device we have not seen before');
begin
  if coalesce(p_email, '') = '' then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('known_device:' || p_who, 0));
  delete from app.known_device where who = p_who and last_at < now() - interval '365 days';
  v_known := exists (select 1 from app.known_device where who = p_who);
  v_new := not exists (select 1 from app.known_device where who = p_who and device = v_dev);
  insert into app.known_device (who, device) values (p_who, v_dev) on conflict (who, device) do update set last_at = now();
  if not (v_known and v_new) or not app.rate_check('new_device:' || md5(p_who), 3, '1 day') then return false; end if;
  return app.notify('account_security_notice', p_email, jsonb_build_object('first_name', p_name, 'sign_in', true, 'url', p_url,
    'change', 'Someone signed in to your account from ' || v_label || ' on ' || to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD') || ' at ' || app.clock_words((now() at time zone 'America/Toronto')::time)),
    'new_device:' || md5(p_who || v_dev) || ':' || extract(epoch from now())::bigint) is not null;
exception when others then
  raise warning 'sign_in_seen: %', sqlerrm;
  return false;
end $$;
create function app.client_signed_in(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_email text := lower(btrim(coalesce(p ->> 'email', '')));
begin
  return jsonb_build_object('told', app.sign_in_seen('client:' || v_email, v_email, (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where lower(email) = v_email limit 1), p ->> 'device', p ->> 'label', '/account/settings'));
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'client_welcome' then$old$, $new$    when 'client_signed_in' then return app.client_signed_in(p);
    when 'client_welcome' then$new$);
select pg_temp.patch_fn('app.sub_login_finish(jsonb)'::regprocedure, $old$  return jsonb_build_object('ok', true, 'days'$old$,
  $new$  perform app.sign_in_seen('crew:' || f.id, f.owner_email, split_part(coalesce(f.contact_name, ''), ' ', 1), p ->> 'device', p ->> 'label', '/subcontractor') from public.cleanguys_fleets f where f.id = l.fleet_id;
  return jsonb_build_object('ok', true, 'days'$new$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$  delete from app.client_login where email = v_email;$old$, $new$  delete from app.client_login where email = v_email;
  delete from app.known_device where who = 'client:' || v_email;$new$);
update app.notification_catalogue set trigger = 'The phone number of an account changed, or someone signed in from a new device.' where code = 'account_security_notice';

-- ------------------------------------------------------------------ 4. words to a client carry our own address and number, or the client's
-- null when they do; else what to take out. p_given: all the person gave us (addresses, numbers, their own words).
create function app.contact_out_error(p_body text, p_given text) returns text
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t text := lower(coalesce(p_body, '')); g text := lower(coalesce(p_given, '')); k text; v_ours text[]; v_number text := right(regexp_replace(app.setting_text('support_phone', ''), '\D', '', 'g'), 10);
begin
  select array_agg(distinct d) into v_ours from (
    select split_part(lower(app.setting_text(x, '')), '@', 2) d from unnest(array['support_email', 'email_from_address', 'email_reply_to', 'etransfer_email']) x
    union select regexp_replace(lower(app.setting_text('site_origin', '')), '^https?://(www\.)?|[:/].*$', '', 'g')) y where d <> '';
  -- no address of ours in Settings: we cannot tell ours from another. The name of a picture or a file is no address
  if v_ours is not null then
    select h[1] into k from regexp_matches(t, '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})', 'g') h
     where h[1] !~ '(@\d+x\.[a-z]+|\.(png|jpe?g|gif|webp|avif|svg|heic|ico|tiff?|bmp|pdf|docx?|xlsx?|csv|txt|zip|mp4|mov))$' and split_part(h[1], '@', 2) <> all (v_ours)
       and not exists (select 1 from regexp_matches(g, '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})', 'g') w where w[1] = h[1]) limit 1;
    if k is not null then return 'Take out ' || k || ': a message to a client carries our own address only.'; end if;
  end if;
  if length(v_number) < 10 then return null; end if;
  -- a serial, job, order or tracking number is no phone number
  t := regexp_replace(t, '\m(serial|s/n|model|order|job|tracking|parcel|reference|ref|invoice|quote|ticket|claim|permit|policy|wsib|hst|confirmation)\M((\s|[:#.])*\m(number|no|num|nr|code|id|is|was)\M)*[\s:#.]*[a-z0-9-]*[0-9][0-9 ./-]*', ' ', 'g');
  select h[1] into k from regexp_matches(t, '(?:^|[^0-9a-z-])((?:\+?1[\s./-]{0,3})?\(?[2-9]\d{2}\)?[\s./-]{1,3}[2-9]\d{2}[\s./-]{1,3}\d{4}|(?<=(?:call|text|phone|reach|cell|whatsapp)\D{0,20})\+?1?[2-9]\d{2}[2-9]\d{6})(?![0-9a-z]|[\s./-]\d)', 'g') h
   where right(regexp_replace(h[1], '\D', '', 'g'), 10) <> v_number and position(right(regexp_replace(h[1], '\D', '', 'g'), 10) in regexp_replace(g, '\D', '', 'g')) = 0 limit 1;
  if k is not null then return 'Take out ' || btrim(k) || ': a message to a client carries our own phone number only.'; end if;
  return null;
end $$;
create function app.contact_out_check(p_body text, p_given text, p_code text default 'P0001') returns void
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v text := app.contact_out_error(p_body, p_given);
begin
  if v is not null then raise exception '%', v using errcode = p_code; end if;
end $$;
-- all a client gave us: the address and number on the record and on their requests, and what they wrote
create function app.contact_given(p_email text) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select concat_ws(' ', p_email,
    (select string_agg(concat_ws(' ', c.email, c.phone), ' ') from public.cleanguys_customers c where lower(c.email) = lower(p_email)),
    (select string_agg(concat_ws(' ', l.email, l.phone, l.message), ' ') from app.lead l where l.email = lower(p_email)),
    (select string_agg(concat_ws(' ', r.phone, r.access_notes), ' ') from app.quote_request r where r.email = lower(p_email))) $$;

select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $old$  perform pg_advisory_xact_lock($old$, $new$  perform app.contact_out_check(v_subject || ' ' || v_body, app.contact_given(v_to));
  perform pg_advisory_xact_lock($new$);
select pg_temp.patch_fn('app.chat_staff_do(uuid, text, jsonb)'::regprocedure, $old$    insert into app.chat_message (conversation_id, sender, staff_id, body) values$old$,
  $new$    perform app.contact_out_check(v_body, concat_ws(' ', app.contact_given(c.email), c.phone, (select string_agg(m.body, ' ') from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor')), '22023');
    insert into app.chat_message (conversation_id, sender, staff_id, body) values$new$);
select pg_temp.patch_fn('app.job_issue_close(jsonb)'::regprocedure, $old$  if i.by_kind = 'client' then$old$, $new$  if i.by_kind = 'client' then
    perform app.contact_out_check(i.answer, app.contact_given(j.customer_email) || ' ' || i.body) from public.cleanguys_jobs j where j.id = i.job_id;$new$);
select pg_temp.patch_fn('app.quote_request_decline(jsonb)'::regprocedure, $old$  perform app.quote_request_status($old$, $new$  perform app.contact_out_check(v_why, app.contact_given(coalesce(r.email, l.email)) || ' ' || concat_ws(' ', l.phone, l.message));
  perform app.quote_request_status($new$);
select pg_temp.patch_fn('app.job_change_decide(jsonb)'::regprocedure, $old$  update app.job_change set status = case$old$, $new$  perform app.contact_out_check(v_answer, app.contact_given(j.customer_email));
  update app.job_change set status = case$new$);
select pg_temp.patch_fn('app.job_date_propose(jsonb)'::regprocedure, $old$  update app.date_proposal set status = 'withdrawn'$old$, $new$  perform app.contact_out_check(p ->> 'note', app.contact_given(j.customer_email));
  update app.date_proposal set status = 'withdrawn'$new$);
select pg_temp.patch_fn('app.etransfer_declined(jsonb)'::regprocedure, $old$  if not app.rate_check($old$, $new$  perform app.contact_out_check(v_reason, app.contact_given(coalesce(i.customer_email, q.customer_email)));
  if not app.rate_check($new$);

-- ------------------------------------------------------------------ 5. everyone who waits for a person here
-- Texts and calls of the shared line are kept in the hub, not here: the page links to them.
select pg_temp.patch_fn('app.unanswered_list(jsonb)'::regprocedure, $old$     where m.direction = 'in' and not t.marketing_opt_out$old$, $new$     where m.direction = 'in' and not t.marketing_opt_out
    union all
    -- a chat that waits for a person, or where the visitor wrote last
    select 'chat', c.id::text, coalesce(nullif(c.name, ''), c.email, 'Chat visitor'), case when c.status = 'waiting' then coalesce(c.human_requested_at, m.at) else m.at end, left(m.body, 140), '/staff/chat', c.phone
      from app.chat_conversation c
      join lateral (select x.* from app.chat_message x where x.conversation_id = c.id and x.sender in ('visitor', 'staff') order by x.id desc limit 1) m on true
     where c.status in ('waiting', 'human') and m.sender = 'visitor' and c.last_message_at > now() - interval '30 days'
    union all
    -- a reported problem nobody answered: for Dispatch, who answer it
    select 'problem', i.id::text, case i.by_kind when 'client' then coalesce((select nullif(u.name, '') from public.cleanguys_customers u where u.id = j.customer_id), 'The client') else coalesce((select f.name from public.cleanguys_fleets f where f.id = i.fleet_id), 'The crew') end || ', job ' || j.job_number,
           i.created_at, left(i.body, 140), '/staff/incidents', case i.by_kind when 'client' then (select u.phone from public.cleanguys_customers u where u.id = j.customer_id) else (select f.phone from public.cleanguys_fleets f where f.id = i.fleet_id) end
      from app.job_issue i join public.cleanguys_jobs j on j.id = i.job_id
     where i.status = 'open' and i.visit_job_id is null and current_setting('app.staff_role', true) in ('admin', 'dispatch')
    union all
    -- a crew's message on a job: answered on the Admin page of the job
    select 'crew', m.job_id::text, coalesce((select f.name from public.cleanguys_fleets f where f.id = j.fleet_id), 'The crew') || ', job ' || j.job_number, m.created_at, left(m.message, 140), '/admin/jobs/' || m.job_id, null
      from public.cleanguys_jobs j
      join lateral (select * from public.cleanguys_messages x where x.job_id = j.id order by x.created_at desc limit 1) m on true
     where m.sender_type = 'fleet' and m.created_at > now() - interval '30 days' and current_setting('app.staff_role', true) = 'admin'$new$);

-- ------------------------------------------------------------------ 6. a chat begun before the sign-in gets the client's name too
select pg_temp.patch_fn('app.chat_open(jsonb)'::regprocedure, $old$    select * into c from app.chat_conversation where token = p ->> 'token';$old$, $new$    select * into c from app.chat_conversation where token = p ->> 'token';
    if c.id is not null and c.email is null and nullif(p ->> 'email', '') is not null then
      update app.chat_conversation set email = left(p ->> 'email', 254), name = coalesce(name, left(nullif(p ->> 'name', ''), 120)) where id = c.id returning * into c;
    end if;$new$);

revoke all on function app.job_paid_over(uuid), app.job_paid_over_sync(uuid), app.paid_over_watch(), app.job_running(public.cleanguys_jobs), app.sign_in_seen(text, text, text, text, text, text), app.client_signed_in(jsonb),
  app.contact_out_error(text, text), app.contact_out_check(text, text, text), app.contact_given(text) from public, anon, authenticated, service_role;
update app.schema_marker set version = 226, applied_at = now();
