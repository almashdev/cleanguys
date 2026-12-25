-- 0127 REQ-068: after the job. Book again, report a problem, and the documents list.
--   1. Book again: one tap on a finished job sends a new quote request with the same service, address and work. A second tap
--      within a day gives the same request back.
--   2. Report a problem: within a set number of days after the job, with photos. It is a job_issue like the ones crews
--      send (0037), so Dispatch answers it in the same place, and an open one still holds the crew's payout. Damage opens a
--      damage claim as before, now marked as reported by the client.
--   3. We come back: Dispatch books a new visit from the problem. It is a job of its own (redo_of) with no price: a charge on
--      it is refused, it asks for no review and no tip, and it is closed as paid when done. The problem closes with it.
--   4. Documents: signed agreements, quotes, invoices and receipts of one client, by email, and the numbers for a PDF.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.settings (key, value, section, label, hint, is_public) values
  ('problem_report_days', '14', 'problems', 'Days a client can report a problem after a job', '0 turns the form off.', false),
  ('problem_photos_max', '6', 'problems', 'Photos on one report', '1 to 10.', false),
  ('hst_number', '""', 'business', 'HST number', 'Printed on invoice and receipt PDFs. Empty: not printed.', false)
on conflict (key) do nothing;

insert into app.notification_catalogue (code, audience, category, trigger, label) values
  ('client_problem_received', 'client', 'transactional', 'app.client_problem_add: a client reports a problem on a finished job', 'We got your report'),
  ('client_problem_answered', 'client', 'transactional', 'app.job_issue_close: Dispatch answers a problem a client reported', 'Our answer to your report')
on conflict (code) do nothing;

-- ------------------------------------------------------------------ the tables
alter table app.job_issue
  add column by_kind text not null default 'crew' check (by_kind in ('crew', 'client')),
  add column photo_keys text[] not null default '{}' check (cardinality(photo_keys) <= 10),
  add column visit_job_id uuid references public.cleanguys_jobs (id) on delete set null,
  alter column fleet_id drop not null,
  drop constraint job_issue_kind_check,
  add constraint job_issue_kind_check check (kind in ('access', 'weather', 'damage', 'extra_work', 'client', 'safety', 'missed', 'quality', 'other')),
  add constraint job_issue_who check (by_kind = 'client' or fleet_id is not null);
create index job_issue_visit on app.job_issue (visit_job_id);
create unique index job_issue_client_open on app.job_issue (job_id) where by_kind = 'client' and status = 'open';

alter table public.cleanguys_jobs add column redo_of uuid references public.cleanguys_jobs (id);
create index cleanguys_jobs_redo_of on public.cleanguys_jobs (redo_of);
create unique index cleanguys_jobs_redo_open on public.cleanguys_jobs (redo_of) where redo_of is not null and status in ('quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress');

-- ------------------------------------------------------------------ a visit to make it right is free
create function app.job_redo_free() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if exists (select 1 from public.cleanguys_jobs where id = new.job_id and redo_of is not null) then raise exception 'This visit makes an earlier job right, so nothing is charged on it. Quote new work as its own job.' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger job_charge_redo before insert on app.job_charge for each row execute function app.job_redo_free();
create trigger invoice_redo before insert on public.cleanguys_invoices for each row when (new.job_id is not null) execute function app.job_redo_free();

create function app.job_redo_done() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i app.job_issue;
begin
  if new.status = 'completed' then
    update public.cleanguys_jobs set status = 'paid', updated_at = now() where id = new.id;   -- nothing to pay: it is finished
    for i in update app.job_issue set status = 'closed', answer = 'We came back and finished the work.', closed_at = now() where visit_job_id = new.id and status = 'open' returning * loop
      update app.todo set done_at = now(), closed_by = 'rule' where job_id = i.job_id and kind = 'job_issue' and done_at is null and not exists (select 1 from app.job_issue x where x.job_id = i.job_id and x.status = 'open');
    end loop;
  elsif new.status = 'cancelled' then
    update app.job_issue set visit_job_id = null where visit_job_id = new.id and status = 'open';
  end if;
  return new;
end $$;
create trigger job_redo_done after update of status on public.cleanguys_jobs for each row
  when (new.redo_of is not null and new.status in ('completed', 'cancelled') and old.status is distinct from new.status) execute function app.job_redo_done();

select pg_temp.patch_fn('app.job_notice_vars(public.cleanguys_jobs)'::regprocedure, $old$'tip_url', case when app.setting_bool('tips_on', true) then$old$, $new$'redo', j.redo_of is not null, 'tip_url', case when j.redo_of is null and app.setting_bool('tips_on', true) then$new$);
select pg_temp.patch_fn('app.job_reviews()'::regprocedure, $old$and b.fleet_id is not null and b.customer_email is not null$old$, $new$and b.fleet_id is not null and b.redo_of is null and b.customer_email is not null$new$);
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $old$case when app.setting_bool('tips_on', true) and j.status$old$, $new$case when j.redo_of is null and app.setting_bool('tips_on', true) and j.status$new$);
select pg_temp.patch_fn('app.client_job(jsonb)'::regprocedure, $old$'can_rate', j.fleet_id is not null and$old$, $new$'can_rate', j.redo_of is null and j.fleet_id is not null and$new$);
-- a visit to make a job right is not an earlier job, and not a job that earns anything
select pg_temp.patch_fn('app.referral_why(uuid, text, text, text, uuid)'::regprocedure, $old$where j.status <> 'cancelled' and j.id is distinct from p_job$old$, $new$where j.status <> 'cancelled' and j.redo_of is null and j.id is distinct from p_job$new$);
select pg_temp.patch_fn('app.code_discount(text, integer, uuid)'::regprocedure, $old$and j.status <> 'cancelled' and j.quote_id$old$, $new$and j.status <> 'cancelled' and j.redo_of is null and j.quote_id$new$);
select pg_temp.patch_fn('app.referral_paid()'::regprocedure, $old$begin
  select * into f$old$, $new$begin
  if new.redo_of is not null then return new; end if;
  select * into f$new$);

-- ------------------------------------------------------------------ book again
create function app.client_book_again(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; o public.cleanguys_jobs; r app.quote_request; c public.cleanguys_customers; v_slug text; v_slugs jsonb; v_work text;
begin
  j := app.client_job_of(p ->> 'email', case when p ->> 'job_id' ~ '^[0-9a-f-]{36}$' then (p ->> 'job_id')::uuid end);
  if j.id is null then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  if j.status not in ('completed', 'invoiced', 'paid') then raise exception 'You can book it again once this job is done.' using errcode = 'P0001'; end if;
  if j.site_id is not null then raise exception 'This job was done by a partner company. Ask them for the next one.' using errcode = 'P0001'; end if;
  if j.redo_of is not null then select * into o from public.cleanguys_jobs where id = j.redo_of; j := o; end if;
  v_slug := replace(j.service_type, '_', '-');
  if not exists (select 1 from app.service where slug = v_slug and active) then raise exception 'We do not take online requests for this service right now. Call us and we will help.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('book_again:' || lower(j.customer_email)));
  select * into r from app.quote_request where email = lower(j.customer_email) and service_slug = v_slug and status = 'requested' and created_at > now() - interval '24 hours'
     and app.address_key(address_line) is not distinct from app.address_key(j.service_address ->> 'line1') order by created_at desc limit 1;
  if found then return jsonb_build_object('ok', true, 'number', r.number, 'again', true); end if;
  select * into c from public.cleanguys_customers where id = j.customer_id;
  select string_agg(x.description || case when x.quantity <> 1 then ' (' || trim_scale(x.quantity) || ')' else '' end, ', ') into v_work from public.cleanguys_job_items x where x.job_id = j.id;
  -- every service of the job that is still offered, the main one first
  select jsonb_agg(z.slug order by z.slug <> v_slug, z.n) into v_slugs from (select d.slug, min(d.n) n from (select v_slug slug, 0::bigint n
      union all select l.service_slug, l.position from app.quote_line l where l.quote_id = j.quote_id and l.kind = 'service'
      union all select x.slug, 1000 + x.n from public.cleanguys_quotes q join app.quote_request r0 on r0.id = q.quote_request_id cross join lateral unnest(r0.service_slugs) with ordinality x(slug, n) where q.id = j.quote_id
        and not exists (select 1 from app.quote_line l where l.quote_id = q.id and l.kind = 'service' and l.service_slug is not null)) d group by d.slug) z join app.service s on s.slug = z.slug and s.active;
  return app.submit_quote_request(jsonb_build_object('service', v_slug, 'services', v_slugs, 'email', j.customer_email, 'name', coalesce(c.name, ''), 'phone', coalesce(app.phone_e164(c.phone), ''),
    'address', coalesce(j.service_address ->> 'line1', c.address, ''), 'city', coalesce(j.service_address ->> 'city', c.city, ''), 'postal', coalesce(j.service_address ->> 'postal', ''),
    'property_type', coalesce(j.service_address ->> 'property_type', 'house'), 'message', left('The same as job ' || j.job_number || coalesce(': ' || v_work, '') || '.' || coalesce(E'\n' || j.notes, ''), 2000),
    'path', '/account/jobs', 'source', 'account', 'rate_key', coalesce(p ->> 'rate_key', '')));
end $$;

-- ------------------------------------------------------------------ report a problem
create function app.job_done_on(j public.cleanguys_jobs) returns date language sql stable set search_path = pg_catalog, pg_temp as $$
  select coalesce((j.sub_done_at at time zone 'America/Toronto')::date, j.scheduled_date, (j.updated_at at time zone 'America/Toronto')::date) $$;
create function app.problem_until(j public.cleanguys_jobs) returns date language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when j.status in ('completed', 'invoiced', 'paid') and app.setting_int('problem_report_days', 14) > 0 then app.job_done_on(j) + app.setting_int('problem_report_days', 14) end $$;

create function app.client_problem_add(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; i app.job_issue; v_until date; v_keys text[]; v_first text;
begin
  j := app.client_job_of(p ->> 'email', case when p ->> 'job_id' ~ '^[0-9a-f-]{36}$' then (p ->> 'job_id')::uuid end);
  if j.id is null then raise exception 'That job was not found.' using errcode = 'P0001'; end if;
  v_until := app.problem_until(j);
  if v_until is null then raise exception 'You can report a problem here once the job is done. Before that, call us.' using errcode = 'P0001'; end if;
  if v_until < (now() at time zone 'America/Toronto')::date then raise exception 'The time to report a problem online ended on %. Call us and we will see what we can do.', to_char(v_until, 'FMMonth FMDD, YYYY') using errcode = 'P0001'; end if;
  if coalesce(p ->> 'kind', '') not in ('missed', 'quality', 'damage', 'other') then raise exception 'Choose what the problem is about.' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p ->> 'body', ''))) < 10 then raise exception 'Say what is wrong and where, in a sentence or two.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.job_issue where job_id = j.id and by_kind = 'client' and status = 'open') then raise exception 'We already have your report on this job and are working on it. Reply to our email to add something.' using errcode = 'P0001'; end if;
  select coalesce(array_agg(k), '{}') into v_keys from (select k from jsonb_array_elements_text(coalesce(p -> 'photo_keys', '[]'::jsonb)) k where k ~ '^evidence/[a-z0-9/-]+\.(jpg|png|webp)$' limit least(greatest(app.setting_int('problem_photos_max', 6), 1), 10)) x;
  insert into app.job_issue (job_id, fleet_id, by_kind, kind, body, photo_keys) values (j.id, j.fleet_id, 'client', p ->> 'kind', left(btrim(p ->> 'body'), 2000), v_keys) returning * into i;
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, fleet_id, url)
  values ('Answer the client on job ' || j.job_number || ': ' || i.kind, left(i.body, 200), 1, 'client', 'job_issue', 'dispatch', now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, j.id, j.fleet_id, '/staff/incidents');
  perform app.notify_staff('staff_job_issue', array['dispatch'], 'The client reports a problem on job ' || j.job_number, '/staff/incidents',
    jsonb_build_object('company', 'The client', 'job_number', j.job_number, 'kind', i.kind, 'body', left(i.body, 300)), 'urgent', 'staff_job_issue:' || i.id);
  select split_part(coalesce(name, ''), ' ', 1) into v_first from public.cleanguys_customers where id = j.customer_id;
  perform app.notify('client_problem_received', j.customer_email, jsonb_build_object('first_name', v_first, 'job_number', j.job_number, 'body', left(i.body, 300), 'photos', cardinality(i.photo_keys)), 'client_problem_received:' || i.id);
  insert into app.activity (kind, summary, url) values ('job', 'The client reported a problem on job ' || j.job_number, '/staff/incidents');
  perform app.live_bump(array['jobs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'id', i.id);
end $$;

-- the client's reports, as they see them, and what this job still offers (the account job page)
create function app.client_job_more(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; v_until date;
begin
  j := app.client_job_of(p ->> 'email', case when p ->> 'job_id' ~ '^[0-9a-f-]{36}$' then (p ->> 'job_id')::uuid end);
  if j.id is null then return null; end if;
  v_until := app.problem_until(j);
  return jsonb_build_object('id', j.id, 'service', app.services_of(j.quote_id, j.service_type),
    'can_again', j.status in ('completed', 'invoiced', 'paid') and j.site_id is null and exists (select 1 from app.service where slug = replace(j.service_type, '_', '-') and active),
    'redo_of', (select o.job_number from public.cleanguys_jobs o where o.id = j.redo_of),
    'report_until', case when v_until >= (now() at time zone 'America/Toronto')::date and not exists (select 1 from app.job_issue i where i.job_id = j.id and i.by_kind = 'client' and i.status = 'open') then v_until end,
    'photos_max', least(greatest(app.setting_int('problem_photos_max', 6), 1), 10),
    'problems', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'kind', i.kind, 'body', i.body, 'photos', cardinality(i.photo_keys), 'status', i.status, 'answer', i.answer, 'created_at', i.created_at, 'closed_at', i.closed_at,
        'visit', (select jsonb_build_object('id', v.id, 'date', v.scheduled_date, 'start', v.scheduled_time_start, 'end', v.scheduled_time_end, 'status', v.status) from public.cleanguys_jobs v where v.id = i.visit_job_id)) order by i.created_at desc), '[]'::jsonb)
      from app.job_issue i where i.job_id = j.id and i.by_kind = 'client'));
end $$;

-- Dispatch books the visit that makes it right: a job with no price, on the same address
create function app.problem_visit(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare i app.job_issue; j public.cleanguys_jobs; n public.cleanguys_jobs; v_out jsonb;
begin
  select * into i from app.job_issue where id = (p ->> 'id')::uuid for update;
  if i.id is null then raise exception 'That problem was not found.' using errcode = 'P0001'; end if;
  if i.status <> 'open' then raise exception 'That problem is already closed.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = i.job_id for update;
  if j.status not in ('completed', 'invoiced', 'paid') then raise exception 'This job is still open: move its date instead.' using errcode = 'P0001'; end if;
  if i.visit_job_id is not null then
    -- booked before: this moves it
    select * into n from public.cleanguys_jobs where id = i.visit_job_id;
  else
    insert into public.cleanguys_jobs (job_number, customer_id, customer_email, service_type, service_address, status, quoted_amount_cad, preferred_date, notes, redo_of, site_id, alt_contact_name, alt_contact_phone, sub_payout_cents)
    values ('CG-J-' || nextval('app.job_number'), j.customer_id, j.customer_email, j.service_type, j.service_address, 'quote_accepted', 0, nullif(p ->> 'date', '')::date,
            left('Come back for job ' || j.job_number || '. The client says: ' || i.body, 2000), coalesce(j.redo_of, j.id), j.site_id, j.alt_contact_name, j.alt_contact_phone, 0) returning * into n;
    insert into public.cleanguys_job_items (job_id, description, quantity, unit_price_cad, total_cad) values (n.id, 'Come back and make job ' || j.job_number || ' right', 1, 0, 0);
    update app.job_issue set visit_job_id = n.id where id = i.id;
    insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'job.redo', n.id::text, jsonb_build_object('job_number', n.job_number, 'of', j.job_number, 'issue', i.id));
  end if;
  v_out := app.job_schedule(jsonb_build_object('id', n.id, 'date', p ->> 'date', 'start', p ->> 'start', 'end', p ->> 'end', 'fleet_id', p ->> 'fleet_id', 'force', coalesce((p ->> 'force')::boolean, false)));
  return v_out || jsonb_build_object('job_id', n.id, 'job_number', n.job_number);
end $$;

select pg_temp.patch_fn('app.job_issue_claim()'::regprocedure, $old$(new.job_id, 'crew', case when length(btrim(new.body)) >= 10 then new.body else 'Crew report: ' || new.body end$old$,
  $new$(new.job_id, new.by_kind, case when length(btrim(new.body)) >= 10 then new.body else 'Crew report: ' || new.body end$new$);
select pg_temp.patch_fn('app.job_issue_close(jsonb)'::regprocedure, $old$raise exception 'Write the answer. It goes to the company.'$old$, $new$raise exception 'Write the answer. It goes to the person who reported it.'$new$);
select pg_temp.patch_fn('app.job_issue_close(jsonb)'::regprocedure, $old$  perform app.sub_tell(i.fleet_id, 'subcontractor_issue_answered',$old$,
  $new$  if i.by_kind = 'client' then
    perform app.notify('client_problem_answered', j.customer_email, jsonb_build_object('first_name', (select split_part(coalesce(name, ''), ' ', 1) from public.cleanguys_customers where id = j.customer_id),
      'job_number', j.job_number, 'answer', i.answer), 'client_problem_answered:' || i.id) from public.cleanguys_jobs j where j.id = i.job_id;
    perform app.live_bump(array['jobs', 'todos']);
    return jsonb_build_object('ok', true);
  end if;
  perform app.sub_tell(i.fleet_id, 'subcontractor_issue_answered',$new$);
select pg_temp.patch_fn('app.incidents_list(jsonb)'::regprocedure, $old$'crew', f.name,$old$,
  $new$'crew', f.name, 'by', i.by_kind, 'photos', to_jsonb(i.photo_keys), 'fleet_id', j.fleet_id, 'client', (select c.name from public.cleanguys_customers c where c.id = j.customer_id),
      'can_visit', i.status = 'open' and j.status in ('completed', 'invoiced', 'paid') and (i.visit_job_id is null or exists (select 1 from public.cleanguys_jobs v where v.id = i.visit_job_id and v.status in ('quote_accepted', 'scheduled', 'assigned'))),
      'visit', (select jsonb_build_object('id', v.id, 'job_number', v.job_number, 'date', v.scheduled_date, 'status', v.status) from public.cleanguys_jobs v where v.id = i.visit_job_id),$new$);
-- the crew sees its own reports, not the client's words; staff see who reported it
select pg_temp.patch_fn('app.sub_job_row(public.cleanguys_jobs, boolean)'::regprocedure, $old$from app.job_issue i where i.job_id = j.id)$old$, $new$from app.job_issue i where i.job_id = j.id and i.by_kind = 'crew')$new$);
select pg_temp.patch_fn('app.job_subs(jsonb)'::regprocedure, $old$'company', (select name from public.cleanguys_fleets where id = i.fleet_id), 'kind', i.kind$old$,
  $new$'company', case when i.by_kind = 'client' then 'The client' else (select name from public.cleanguys_fleets where id = i.fleet_id) end, 'kind', i.kind$new$);

-- ------------------------------------------------------------------ documents
create function app.client_papers(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  with me as (select lower(btrim(coalesce(p ->> 'email', ''))) e),
  qs as (select q.* from public.cleanguys_quotes q, me where lower(q.customer_email) = me.e and me.e <> '' and q.status not in ('pending', 'withdrawn') and q.number is not null),
  inv as (select i.* from public.cleanguys_invoices i, me where lower(i.customer_email) = me.e and me.e <> '' and i.status <> 'void'),
  js as (select j.* from public.cleanguys_jobs j, me where lower(j.customer_email) = me.e and me.e <> ''),
  rec as (select y.*, r.job_number from app.payment y join (
      select q.number ref, (select job_number from public.cleanguys_jobs where id = q.job_id) job_number from qs q union all select i.number, (select job_number from public.cleanguys_jobs where id = i.job_id) from inv i
      union all select j.job_number, j.job_number from js j union all select t.number, j.job_number from app.tip t join js j on j.id = t.job_id) r on r.ref = y.reference
     where y.kind in ('charge', 'manual') and y.status = 'succeeded' and y.captured_cents > 0)
  select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'id', x.id, 'title', x.title, 'number', x.number, 'amount_cents', x.cents, 'status', x.status, 'at', x.at, 'link', x.link) order by x.at desc), '[]'::jsonb) from (
    select 'agreement' kind, d.id, 'Signed service agreement' title, replace(d.subject, 'quote:', '') number, null::bigint cents, 'signed' status, d.created_at at, null::text link
      from app.document d where d.party_id in (select c.id from public.cleanguys_customers c, me where lower(c.email) = me.e and me.e <> '')
    union all select 'quote', q.id, app.services_of(q.id, q.service_type), q.number, q.total_cents, case when q.status = 'sent' and q.expires_at <= now() then 'expired' else q.status end, coalesce(q.sent_at, q.created_at), '/q/' || q.view_token from qs q
    union all select 'invoice', i.id, coalesce((select 'Job ' || job_number from public.cleanguys_jobs where id = i.job_id), 'Invoice'), i.number, round(i.amount_cad * 100)::bigint, i.status, i.created_at, '/invoice/' || i.view_token from inv i
    union all select 'receipt', y.id, case when y.reference like 'CG-T-%' then 'Tip, job ' else 'Job ' end || coalesce(y.job_number, y.reference), y.reference, y.captured_cents, case when y.refunded_cents >= y.captured_cents then 'refunded' when y.refunded_cents > 0 then 'part refunded' else 'paid' end, y.created_at, null from rec y
    limit 500) x $$;

-- one quote, invoice or receipt with everything its PDF prints. It is on the list above or it is not this client's.
create function app.client_paper(p jsonb) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare v_kind text := p ->> 'kind'; v_id uuid; q public.cleanguys_quotes; i public.cleanguys_invoices; y app.payment; j public.cleanguys_jobs; m jsonb; v_row jsonb; v_rate text := app.setting_int('tax_rate_bp', 1300) / 100 || '%';
begin
  if v_kind not in ('quote', 'invoice', 'receipt') or coalesce(p ->> 'id', '') !~ '^[0-9a-f-]{36}$' then return null; end if;
  v_id := (p ->> 'id')::uuid;
  select x into v_row from jsonb_array_elements(app.client_papers(p)) x where x ->> 'kind' = v_kind and x ->> 'id' = v_id::text;
  if v_row is null then return null; end if;
  if v_kind = 'quote' then
    select * into q from public.cleanguys_quotes where id = v_id;
    select * into j from public.cleanguys_jobs where id = q.job_id;
    m := jsonb_build_object('lines', (select coalesce(jsonb_agg(jsonb_build_array(l.label || case when l.quantity <> 1 then ' x ' || trim_scale(l.quantity) else '' end, l.total_cents) order by l.position), '[]'::jsonb) from app.quote_line l where l.quote_id = q.id),
      'totals', (select jsonb_agg(t) from (values (jsonb_build_array('Rush', q.rush_cents)), (jsonb_build_array('Discount', -q.discount_cents)), (jsonb_build_array('Your price', q.override_cents)), (jsonb_build_array('HST ' || v_rate, q.tax_cents)), (jsonb_build_array('Total', q.total_cents)), (jsonb_build_array('Deposit to book', q.deposit_cents))) z(t)
        where coalesce((t ->> 1)::bigint, 0) <> 0 or t ->> 0 in ('Total')), 'note', q.note, 'address', q.service_address, 'name', q.customer_name);
  elsif v_kind = 'invoice' then
    select * into i from public.cleanguys_invoices where id = v_id;
    select * into j from public.cleanguys_jobs where id = i.job_id;
    -- the job's lines and charges, then what this invoice asks for; the HST is the part inside the job total
    select * into q from public.cleanguys_quotes where id = j.quote_id;
    m := jsonb_build_object('lines', (select coalesce(jsonb_agg(jsonb_build_array(x.description || case when x.quantity <> 1 then ' x ' || trim_scale(x.quantity) else '' end, round(x.total_cad * 100)::bigint)), '[]'::jsonb) from public.cleanguys_job_items x where x.job_id = j.id)
        || (select coalesce(jsonb_agg(jsonb_build_array(c.label, c.amount_cents) order by c.created_at), '[]'::jsonb) from app.job_charge c where c.job_id = j.id and c.evidence_status <> 'needs_evidence'),
      'totals', (select jsonb_agg(t) from (values (jsonb_build_array('Rush', q.rush_cents)), (jsonb_build_array('Discount', -q.discount_cents)), (jsonb_build_array('Your price', q.override_cents)),
          (jsonb_build_array('HST ' || v_rate, coalesce(q.tax_cents, 0) + (select coalesce(sum(c.tax_cents), 0) from app.job_charge c where c.job_id = j.id and c.evidence_status <> 'needs_evidence'))),
          (jsonb_build_array('Job total', (app.job_money(j.id) ->> 'total_cents')::bigint)), (jsonb_build_array('This invoice', round(i.amount_cad * 100)::bigint))) z(t) where coalesce((t ->> 1)::bigint, 0) <> 0), 'address', j.service_address, 'due', i.due_date, 'paid_at', i.paid_at);
  else
    select * into y from app.payment where id = v_id;
    select * into j from public.cleanguys_jobs where job_number = replace(replace(v_row ->> 'title', 'Tip, job ', ''), 'Job ', '');
    m := jsonb_build_object('lines', jsonb_build_array(jsonb_build_array(case when y.reference like 'CG-T-%' then 'Tip for the crew' when y.reference like 'CG-Q-%' then 'Payment on quote ' || y.reference when y.reference like 'CG-I-%' then 'Payment of invoice ' || y.reference else 'Payment for job ' || y.reference end, y.captured_cents)),
      'totals', (select jsonb_agg(t) from (values (jsonb_build_array('Paid', y.captured_cents)), (jsonb_build_array('Refunded', -y.refunded_cents))) z(t) where (t ->> 1)::bigint <> 0),
      'method', case when y.method = 'gift_card' then 'Gift card' when y.method = 'etransfer' then 'Interac e-Transfer' when y.card_last4 is not null then btrim(coalesce(initcap(y.card_brand), 'Card') || ' ending ' || y.card_last4) else initcap(replace(y.method, '_', ' ')) end, 'address', j.service_address);
  end if;
  return m || jsonb_build_object('kind', v_kind, 'number', v_row ->> 'number', 'status', v_row ->> 'status', 'at', v_row ->> 'at', 'job_number', j.job_number, 'service', app.services_of(coalesce(j.quote_id, q.id), coalesce(j.service_type, q.service_type)),
    'name', coalesce(m ->> 'name', (select c.name from public.cleanguys_customers c where lower(c.email) = lower(btrim(p ->> 'email')) order by c.created_at limit 1)),
    'from', case when coalesce(j.site_id, q.site_id) is null then jsonb_build_object('name', coalesce(nullif(app.setting_text('legal_name'), ''), app.setting_text('business_name')), 'address', app.setting_text('mailing_address'), 'phone', app.setting_text('support_phone'), 'email', app.setting_text('support_email'), 'hst', app.setting_text('hst_number'))
      else (select jsonb_build_object('name', f.name, 'address', '', 'phone', '', 'email', '', 'hst', '') from public.cleanguys_fleets f where f.id = coalesce(j.site_id, q.site_id)) end);
end $$;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'job_reviews' then$old$,
  $new$    when 'client_book_again' then return app.client_book_again(p);
    when 'client_problem_add' then return app.client_problem_add(p);
    when 'client_job_more' then return app.client_job_more(p);
    when 'client_papers' then return app.client_papers(p);
    when 'client_paper' then return app.client_paper(p);
    when 'job_reviews' then$new$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:todo_close' then return app.todo_close(p);$old$,
  $new$    when 'staff_do:todo_close' then return app.todo_close(p);
    when 'staff_read:crews' then perform app.require_role('dispatch'); return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.is_cleanguys desc, f.name), '[]'::jsonb) from public.cleanguys_fleets f where f.status = 'active');
    when 'staff_do:problem_visit' then perform app.require_role('dispatch'); return app.problem_visit(p);$new$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname in ('job_redo_free', 'job_redo_done', 'client_book_again', 'job_done_on', 'problem_until', 'client_problem_add', 'client_job_more', 'problem_visit', 'client_papers', 'client_paper') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
update app.schema_marker set version = 127, applied_at = now();
