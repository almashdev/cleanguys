-- 0101 Kit 0.50.0 for CleanGuys (almash REQ-112, REQ-103, REQ-001). The kit's templates, in this order; each part says what it does:
--   1 lead-email      staff email a lead from the site       2 alert-who     one person's alerts are one card
--   3 company         the caller's company for the hub       4 payouts       airwallex-payout-proven, whole
--   5 card-refused    a payment that cannot open is told      6 unlinked      payments-webhook-guards part 2 (part 1 is 0054)
--   7 chat-waiting    a waiting chat still gets known answers 8 new section   a new academy section locks nobody out who had finished
-- The site reaches app only through public.server and public.door, so the templates' grants to service_role are left out.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- 1 lead-email: what is CleanGuys' own, then the kit's part
create function app.lead_email_to(p_staff uuid, p_id text) returns text
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text;
begin
  select email into v from app.lead where id = p_id::uuid and app.lead_seen(owner_id);
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.lead_email_put(p_to text, p_subject text, p_html text, p_text text) returns void
language sql security definer set search_path = app, pg_temp as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category, reply_to) values (p_to, p_subject, p_html, p_text, 'transactional', nullif(app.setting_text('email_reply_to'), '')) $$;
create function app.lead_email_done(p_staff uuid, p_id text, p_subject text, p_body text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old text;
begin
  select status into v_old from app.lead where id = p_id::uuid for update;
  insert into app.lead_note (lead_id, staff_id, body) values (p_id::uuid, p_staff, left('Emailed: ' || p_subject || E'\n\n' || p_body, 2000));
  update app.lead set status = case when status = 'new' then 'contacted' else status end, owner_id = coalesce(owner_id, p_staff), claimed_at = coalesce(claimed_at, now()), last_contact_at = now(), updated_at = now() where id = p_id::uuid;
  if v_old = 'new' then insert into app.status_history (kind, subject_id, from_status, to_status, staff_id) values ('lead', p_id::uuid, 'new', 'contacted', p_staff); end if;
  update app.todo set done_at = now(), closed_by = p_staff where lead_id = p_id::uuid and done_at is null and kind = 'lead_followup' and source = 'contact';
  insert into app.activity (kind, summary, url, actor) values ('lead_email', 'Emailed a lead: ' || left(p_subject, 120), '/staff/leads/' || p_id, p_staff::text);
  perform app.live_bump(array['leads', 'todos', 'activity']);
end $$;

-- ---------------------------------------------------------------- 1 lead-email, the kit
create table app.lead_email_sent (
  id        bigint generated always as identity primary key,
  lead_id   text not null check (length(lead_id) between 1 and 80),
  staff_id  uuid references app.staff (id) on delete set null,
  subject   text not null check (length(subject) between 1 and 200),
  body_hash text not null,
  sent_at   timestamptz not null default now()
);
create index lead_email_sent_lead on app.lead_email_sent (lead_id, sent_at desc);
create index lead_email_sent_staff on app.lead_email_sent (staff_id);
alter table app.lead_email_sent enable row level security;
revoke all on app.lead_email_sent from public, anon, authenticated, service_role;

-- p: id (the lead), subject and body as typed, html and text as the server made them from those (kit email, sendLeadEmail)
create function app.lead_email_send(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_id text := left(btrim(coalesce(p ->> 'id', '')), 80);
  v_subject text := btrim(regexp_replace(coalesce(p ->> 'subject', ''), '\s+', ' ', 'g'));
  v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', ''), E' \n\t');
  v_to text; v_first boolean;
begin
  if p_staff is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if length(v_subject) not between 1 and 200 then raise exception 'Write a subject of up to 200 characters.' using errcode = 'P0001'; end if;
  if length(v_body) not between 2 and 20000 then raise exception 'Write a message of 2 to 20,000 characters.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'html', '') = '' or coalesce(p ->> 'text', '') = '' then raise exception 'The email was not made. Try again.' using errcode = 'P0001'; end if;
  v_to := nullif(lower(btrim(app.lead_email_to(p_staff, v_id))), '');
  if v_to is null then raise exception 'This lead left no email address.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_to, 'transactional') then raise exception 'Email to this address does not arrive. Reach them another way.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_email:' || v_id, 0));
  -- Send tapped twice is one email
  if exists (select 1 from app.lead_email_sent where lead_id = v_id and staff_id = p_staff and body_hash = md5(v_subject || v_body) and sent_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', true, 'again', true);
  end if;
  if not app.rate_check('lead_email:' || p_staff, 60, '1 hour') then raise exception 'That is a lot of emails in one hour. Wait a little, then send the next one.' using errcode = 'P0001'; end if;
  v_first := not exists (select 1 from app.lead_email_sent where lead_id = v_id);
  insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash) values (v_id, p_staff, v_subject, md5(v_subject || v_body));
  perform app.lead_email_put(v_to, v_subject, p ->> 'html', p ->> 'text');
  perform app.lead_email_done(p_staff, v_id, v_subject, v_body);
  return jsonb_build_object('ok', true, 'first', v_first);
end $$;
revoke all on function app.lead_email_send(uuid, jsonb), app.lead_email_to(uuid, text), app.lead_email_put(text, text, text, text), app.lead_email_done(uuid, text, text, text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:lead_note' then$old$, $new$    when 'staff_do:lead_email' then perform app.require_role('sales'); return app.lead_email_send(p_staff, p);
    when 'staff_do:lead_note' then$new$);

-- ---------------------------------------------------------------- 2 alert-who: the person behind the record an alert opens
create function app.alert_about(p_url text) returns table (visitor text, email text, phone text)
language sql stable security definer set search_path = app, pg_temp as $$
  select l.visitor, l.email, l.phone from app.lead l where l.id = substring(p_url from '^/staff/leads/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select c.visitor_id::text, c.email, c.phone from app.chat_conversation c where c.id = substring(p_url from '^/staff/chat\?c=([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select l.visitor, coalesce(c.email, q.customer_email), coalesce(c.phone, q.phone) from public.cleanguys_quotes q left join public.cleanguys_customers c on c.id = q.customer_id left join app.quote_request r on r.id = q.quote_request_id left join app.lead l on l.id = r.lead_id where q.id = substring(p_url from '^/staff/quotes/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select null, coalesce(c.email, j.customer_email), c.phone from public.cleanguys_jobs j left join public.cleanguys_customers c on c.id = j.customer_id where j.id = substring(p_url from '^/staff/jobs/([0-9a-f]{8}-[0-9a-f-]{27})')::uuid
  union all select substring(p_url from '^/staff/visitors\?v=([^&#]+)'), null, null where p_url ~ '^/staff/visitors\?v=.' $$;

-- ---------------------------------------------------------------- 2 alert-who, the kit
create index if not exists lead_visitor on app.lead (visitor);
create function app.alert_who(p_url text) returns text[]
language sql stable security definer set search_path = app, pg_temp as $$
  select array_agg(distinct md5(m.k || m.v)) from app.alert_about(p_url) a
  cross join lateral (values
    -- a browser two people gave their address in (a shared computer) joins nobody
    ('v:', case when (select count(distinct lower(l.email)) from app.lead l where l.visitor = a.visitor) < 2 then nullif(a.visitor, '') end),
    ('e:', nullif(lower(btrim(a.email)), '')),
    ('p:', case when length(regexp_replace(a.phone, '\D', '', 'g')) >= 10 then right(regexp_replace(a.phone, '\D', '', 'g'), 10) end)) m (k, v)
  where m.v is not null $$;
revoke all on function app.alert_who(text), app.alert_about(text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.alerts_list(jsonb)'::regprocedure, $old$'url', a.url,$old$, $new$'url', a.url, 'who', app.alert_who(a.url),$new$);
select pg_temp.patch_fn('app.track_ingest(jsonb)'::regprocedure, $old$'/staff/visitors', 'visitors'$old$, $new$'/staff/visitors?v=' || v_vid::text, 'visitors'$new$);

-- ---------------------------------------------------------------- 3 the company a commercial client gave, for the hub's call pop-up
select pg_temp.patch_fn('app.api_customer_lookup(jsonb)'::regprocedure, $old$'name', coalesce(c.name, l.name),$old$,
  $new$'name', coalesce(c.name, l.name), 'company', nullif(btrim(left(btrim(c.company_name), 120)), ''),$new$);

-- ---------------------------------------------------------------- 4 payouts: what the first real ones taught
-- A payout the claim will refuse (its payment was refunded or is disputed, its bank account is not the verified current one, a
-- hand payment To do is open): it is passed on, so the claim says why, but it reserves no money.
create function app.payout_awx_refused(p_id uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.payout o where o.id = p_id and (
       exists (select 1 from app.payment s where s.id = o.source_payment and (s.disputed or s.status <> 'succeeded' or s.refunded_cents >= s.captured_cents))
    or not exists (select 1 from app.payout_bank b where b.id = o.bank_id and b.is_current and b.verified_at is not null)
    or exists (select 1 from app.todo t where t.source = 'payout:' || o.id::text and t.done_at is null)))
$$;

-- p: {ids: [the due payouts in order], available_cents}. No ids: nothing waits, so an open wallet To do is over.
create function app.payout_awx_fit(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  r record;
  v_left bigint := greatest((p ->> 'available_cents')::bigint, 0);
  v_send uuid[] := '{}';
  v_n integer := 0;
  v_wait bigint := 0;
  v_title text;
begin
  if jsonb_array_length(coalesce(p -> 'ids', '[]')) > 0 and p ->> 'available_cents' is null then raise exception 'No wallet amount' using errcode = '22023'; end if;
  for r in select o.id, o.amount_cents, o.request_id from jsonb_array_elements_text(coalesce(p -> 'ids', '[]')) with ordinality x (id, n)
             join app.payout o on o.id = x.id::uuid order by x.n loop
    if app.payout_awx_refused(r.id) then v_send := v_send || r.id; continue; end if;
    -- one that was tried before may already be at Airwallex: it always goes on, so its answer is looked up
    if r.amount_cents <= v_left or r.request_id is not null then
      v_send := v_send || r.id; v_left := greatest(v_left - r.amount_cents, 0);
    else
      v_n := v_n + 1; v_wait := v_wait + r.amount_cents;
    end if;
  end loop;
  if v_n = 0 then
    update app.todo set done_at = now() where source = 'payout_wallet' and done_at is null;
  else
    v_title := format('Add $%s CAD to the Airwallex wallet: %s approved payout%s wait%s. Then %s by %s.', to_char((v_wait - v_left) / 100.0, 'FM999999990.00'), v_n,
      case when v_n = 1 then '' else 's' end, case when v_n = 1 then 's' else '' end, case when v_n = 1 then 'it goes' else 'they go' end, case when v_n = 1 then 'itself' else 'themselves' end);
    update app.todo set title = v_title where source = 'payout_wallet' and done_at is null and title <> v_title;
    if not exists (select 1 from app.todo t where t.source = 'payout_wallet' and (t.done_at is null or t.created_at > now() - interval '1 day')) then
      insert into app.todo (title, due, priority, source) values (v_title, current_date, 1, 'payout_wallet');
    end if;
  end if;
  return jsonb_build_object('send', to_jsonb(v_send), 'waiting', v_n, 'waiting_cents', v_wait);
end $$;

create function app.payout_awx_blocked(p_id uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.todo (title, due, priority, source)
  select format('The approved payout for %s is not sent: the payment behind it was refunded or is disputed. Cancel it on Payouts to banks. A dispute that is won lets it go by itself.', o.reference), current_date, 1, 'payout_failed:' || o.id::text || ':payment'
    from app.payout o where o.id = p_id and not exists (select 1 from app.todo t where t.source = 'payout_failed:' || p_id::text || ':payment')
$$;
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$    return jsonb_build_object('ok', false, 'reason', 'The payment behind it$old$,
  $new$    perform app.payout_awx_blocked(r.id);
    return jsonb_build_object('ok', false, 'reason', 'The payment behind it$new$);

-- What nobody would hear about otherwise. One To do a payout at a time, closed by app.payout_todos_over.
--   tried, answer lost, and no way through Airwallex now (switched off, no verified account): Airwallex may hold the transfer,
--     so it is never asked for by hand;
--   a run that died on the last try, or before the switch went off, leaves 'sending': after an hour it is failed;
--   sent, and Airwallex did not approve the transfer, or has not paid it in ten days.
create function app.payout_awx_back(o app.payout) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select o.status = 'sent' and o.transfer_id not like 'manual:%' and coalesce(o.awx_status, '') in ('APPROVAL_REJECTED', 'APPROVAL_BLOCKED', 'APPROVAL_RECALLED')
$$;
create function app.payout_awx_watch() returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_n integer; v_on boolean := (select on_ from app.payout_switch);
begin
  update app.payout set status = 'failed', claimed_at = null, updated_at = now(), error = coalesce(error, 'The run stopped before Airwallex answered')
   where status = 'sending' and request_id is not null and transfer_id is null and claimed_at < now() - interval '1 hour' and (attempts >= 5 or not v_on or approved_at is null);
  insert into app.todo (title, due, priority, source)
  select format(case when app.payout_awx_back(o) then 'Airwallex did not approve the transfer for %s. Approve it there, or cancel it there and then release or cancel it on Payouts to banks.'
      when o.status = 'sent' then 'The payout for %s was sent but is not paid. Look at the transfer in Airwallex: once it is cancelled there, it shows on Payouts to banks as failed.'
      else 'The payout for %s was tried and Airwallex may hold it. Do not pay it by hand. On Payouts to banks turn sending on, then release it if it failed and approve it: the first try is looked up. Or cancel it there after a look in Airwallex.' end, o.reference),
      current_date, 1, 'payout_failed:' || o.id::text || case when o.status = 'sent' then ':unpaid' else ':unsure' end
    from app.payout o
   where o.request_id is not null
     and ((o.transfer_id is null and o.eligible_at <= now() and (o.status = 'failed' or (o.status = 'pending' and not (v_on and app.payout_bank_of(o.party_id) is not null))))
       or (o.status = 'sent' and o.transfer_id not like 'manual:%' and o.awx_status is distinct from 'PAID' and o.sent_at > now() - interval '60 days'
         and (o.sent_at < now() - interval '10 days' or app.payout_awx_back(o))))
     and not exists (select 1 from app.todo t where t.source like 'payout_failed:' || o.id::text || ':%' and (t.done_at is null or t.done_at > now() - interval '1 day'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
-- a sent payout that is not paid yet is looked up for 60 days; a paid one for 10, for a bank that sends it back
select pg_temp.patch_fn('app.payout_awx_due()'::regprocedure, $old$and o.sent_at > now() - interval '10 days'$old$,
  $new$and o.sent_at > now() - case when o.awx_status = 'PAID' then interval '10 days' else interval '60 days' end$new$);

-- A closed approval To do never stands in the way of the next one (held and released, or the approval taken off). A failed payout
-- has its own To do and cannot be approved before it is released. One that was tried is never asked for by hand.
select pg_temp.patch_fn('app.payouts_manual_todos(integer)'::regprocedure,
  $old$t.source in ('payout:' || o.id::text, 'payout_approve:' || o.id::text))$old$,
  $new$t.source = 'payout:' || o.id::text or (t.source = 'payout_approve:' || o.id::text and t.done_at is null))
       and not (v_awx and app.payout_bank_of(o.party_id) is not null and o.status = 'failed')
       and not (o.request_id is not null and not (v_awx and app.payout_bank_of(o.party_id) is not null))$new$);
select pg_temp.patch_fn('app.payouts_manual_todos(integer)'::regprocedure, $old$return v_n;$old$, $new$return v_n + app.payout_awx_watch();$new$);

alter table app.payout add column awx_gen integer not null default 0;   -- raised when a transfer failed: part of the next request id
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', ''))$old$,
  $new$request_id = coalesce(request_id, 'payout_' || replace(id::text, '-', '') || case when awx_gen > 0 then '_' || awx_gen else '' end)$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure, $old$declare r app.payout; b app.payout_bank;$old$, $new$declare r app.payout; b app.payout_bank; v_tried boolean;$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure,
  $old$  update app.payout set status = 'sending', claimed_at = now()$old$, $new$  v_tried := r.request_id is not null;
  update app.payout set status = 'sending', claimed_at = now()$new$);
select pg_temp.patch_fn('app.payout_awx_claim(uuid)'::regprocedure, $old$'recover', r.attempts > 1$old$, $new$'recover', v_tried$new$);
-- a first try refused for good made no transfer: the next claim starts clean
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $old$set status = 'failed', error = v_err, claimed_at = null$old$, $new$set status = 'failed', request_id = null, error = v_err, claimed_at = null$new$);
select pg_temp.patch_fn('app.payout_awx_result(uuid, jsonb)'::regprocedure,
  $old$transfer_id = null, request_id = null, attempts = 0$old$, $new$transfer_id = null, request_id = null, awx_gen = awx_gen + 1, attempts = 0$new$);

create function app.payout_todos_close(p_id uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.todo set done_at = now() where done_at is null and (source = 'payout_approve:' || p_id::text or source like 'payout_failed:' || p_id::text || ':%')
$$;
create function app.payout_todos_over() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  perform app.payout_todos_close(new.id);
  return new;
end $$;
create trigger payout_todos_over after update of status, awx_status, transfer_id on app.payout for each row
  when (new.status in ('held', 'canceled', 'reversed') or (new.status = 'sent' and (new.awx_status = 'PAID' or new.transfer_id like 'manual:%'))) execute function app.payout_todos_over();

-- The way out of a payout that does not go: an Admin releases it (it waits for an approval again) or cancels it.
--   Tried, no answer kept: a release looks the first try up under the same request id, so it needs nothing. A cancel needs the
--     tick that Airwallex has no transfer with that request id.
--   Sent, not approved in Airwallex: it can still be approved there, so both need the tick that the transfer was cancelled there;
--     the next try has a new request id.
-- p: id, reason (a cancel says why), checked (the tick).
create function app.d_payout_out(p jsonb, p_cancel boolean) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare y app.payout; s app.sub_payout; v_why text := nullif(left(btrim(coalesce(p ->> 'reason', '')), 300), ''); v_back boolean; v_checked boolean := coalesce((p ->> 'checked')::boolean, false);
begin
  if coalesce(current_setting('app.staff_role', true), '') <> 'admin' then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  select * into y from app.payout where id = (p ->> 'id')::uuid for update;
  if not found then raise exception 'That payout was not found.' using errcode = 'P0001'; end if;
  v_back := app.payout_awx_back(y);
  if y.status = 'sending' then raise exception 'It is being sent right now. Look again in 10 minutes.' using errcode = 'P0001'; end if;
  if not (v_back or y.status in ('failed', 'held') or (p_cancel and y.status = 'pending')) then raise exception 'This payout cannot be changed now. Load the page again.' using errcode = 'P0001'; end if;
  if p_cancel and length(coalesce(v_why, '')) < 3 then raise exception 'Write the reason.' using errcode = 'P0001'; end if;
  if v_back and not v_checked then raise exception 'Cancel the transfer % in Airwallex first, then tick the box.', y.transfer_id using errcode = 'P0001'; end if;
  if p_cancel and y.request_id is not null and not v_checked then
    raise exception 'Look in Airwallex for a transfer with the request id % first. When there is none, tick the box.', y.request_id using errcode = 'P0001';
  end if;
  if v_back or (p_cancel and y.request_id is not null) then
    insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'payout.airwallex_checked', y.id::text,
      jsonb_build_object('request_id', y.request_id, 'transfer_id', y.transfer_id, 'awx_status', y.awx_status, 'then', case when p_cancel then 'cancel' else 'release' end));
  end if;
  if v_back then
    update app.payout set status = 'failed', transfer_id = null, request_id = null, awx_status = null, awx_gen = awx_gen + 1, attempts = 0, sent_at = null, claimed_at = null,
        error = 'Transfer ' || y.transfer_id || ' was cancelled in Airwallex', updated_at = now() where id = y.id;
  end if;
  if p_cancel then
    perform app.payout_cancel(app.actor(), y.id, v_why);
    update app.sub_payout set status = 'cancelled', decided_by = app.actor(), decided_at = now(), note = v_why where payout_id = y.id and status = 'approved' returning * into s;
    -- the books: what was posted for it is taken back
    perform app.ledger_post('cancel:' || j.id, case j.kind when 'payout' then 'payout_reversal' else j.kind end, (now() at time zone 'America/Toronto')::date, j.ref, 'Cancelled: ' || j.memo,
        (select jsonb_agg(jsonb_build_object('a', l.account_code, 'party', l.party_id, 'cents', l.credit_cents - l.debit_cents)) from app.journal_line l where l.journal_id = j.id))
      from app.journal j where j.source_key in ('payout:' || y.id, 'sub_cost:' || s.id);
  else
    perform app.payout_hold(app.actor(), y.id, false, v_why);
    -- the To do of a try nobody can look up yet (sending is off, no verified account) stays open
    if v_back or y.request_id is null or ((select on_ from app.payout_switch) and app.payout_bank_of(y.party_id) is not null) then perform app.payout_todos_close(y.id); end if;
  end if;
  perform app.live_bump(array['payouts', 'todos', 'sub:' || y.party_id::text]);
  return jsonb_build_object('ok', true);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'admin_do:payout_switch' then$old$, $new$    when 'admin_do:payout_release' then return app.d_payout_out(p, false);
    when 'admin_do:payout_cancel' then return app.d_payout_out(p, true);
    when 'admin_do:payout_switch' then$new$);
-- the page lists every payout with a way out: failed, tried and unsure, stopped by a refund or a dispute, not approved in Airwallex
select pg_temp.patch_fn('app.s_payout_approvals(jsonb)'::regprocedure, $old$'error', y.error) order by$old$,
  $new$'error', y.error, 'status', y.status, 'request_id', y.request_id, 'transfer_id', y.transfer_id,
        'company', (select f.name from public.cleanguys_fleets f where f.id = y.party_id)) order by$new$);
select pg_temp.patch_fn('app.s_payout_approvals(jsonb)'::regprocedure, $old$where y.status = 'failed')$old$,
  $new$where y.status = 'failed' or app.payout_awx_back(y) or (y.status = 'pending' and (y.request_id is not null or (y.approved_at is not null and app.payout_awx_refused(y.id)))))$new$);

revoke all on function app.payout_awx_back(app.payout), app.d_payout_out(jsonb, boolean), app.payout_awx_fit(jsonb), app.payout_awx_refused(uuid), app.payout_awx_watch(), app.payout_awx_blocked(uuid), app.payout_todos_close(uuid), app.payout_todos_over() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- 5 card-refused
create table app.card_refused (
  key        text primary key check (char_length(key) between 1 and 200),
  title      text not null,
  reason     text not null,
  times      integer not null default 1 check (times >= 1),
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  alerted_at timestamptz
);
create index card_refused_last on app.card_refused (last_at);
alter table app.card_refused enable row level security;
revoke all on app.card_refused from public, anon, authenticated, service_role;

insert into app.alert_rule (rule, label, grp, who, tier, topic, enabled, fixed, hint) values
  ('card_payment_refused', 'A customer cannot pay by card', 'money', array['admin', 'finance'], 'urgent', 'payments', true, false,
   'The card processor refused to open the payment. At most once every 30 minutes for each order or booking.')
on conflict (rule) do nothing;

-- p: key, reference (or null), what (what was being paid), reason, url. Answers {alerted: false}, or {alerted: true, title,
-- detail, url, to: [the Admins' addresses]}.
create function app.card_payment_refused(p jsonb, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_key    text := left(coalesce(nullif(btrim(p ->> 'key'), ''), 'unknown'), 200);
  v_reason text := left(coalesce(nullif(btrim(p ->> 'reason'), ''), 'no reason given'), 300);
  v_url    text := case when p ->> 'url' ~ '^/[^/\\]' then left(p ->> 'url', 300) else '/staff' end;
  v_title  text := left(coalesce(nullif(btrim(p ->> 'reference'), ''), nullif(btrim(p ->> 'what'), ''), 'A payment'), 80) || ': the customer cannot pay by card';
  v_detail text;
  v_last   timestamptz;
  v_todo   uuid;
  r        app.alert_rule;
begin
  delete from app.card_refused where last_at < p_now - interval '30 days';
  -- the row lock makes two refusals at the same moment one alert
  insert into app.card_refused as c (key, title, reason, first_at, last_at) values (v_key, v_title, v_reason, p_now, p_now)
  on conflict (key) do update set title = excluded.title, reason = excluded.reason, times = c.times + 1, last_at = excluded.last_at
  returning alerted_at into v_last;
  if v_last > p_now - interval '30 minutes' then return jsonb_build_object('alerted', false); end if;
  update app.card_refused set alerted_at = p_now where key = v_key;

  v_detail := 'The card processor refused to open the payment: ' || v_reason || '. Nothing was charged. Tell the customer we are on it, offer e-Transfer, and tell an Admin.';
  if not exists (select 1 from app.todo where source = 'card_refused:' || v_key and done_at is null) then
    insert into app.todo (title, priority, source) values (left(v_title || ' (' || v_reason || ')', 300), 1, 'card_refused:' || v_key) returning id into v_todo;
    -- a business whose To dos have an owner role and a link gets them filled
    if exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'role' and not attisdropped) then
      execute 'update app.todo set role = ''finance'' where id = $1' using v_todo; end if;
    if exists (select 1 from pg_attribute where attrelid = 'app.todo'::regclass and attname = 'url' and not attisdropped) then
      execute 'update app.todo set url = $2 where id = $1' using v_todo, v_url; end if;
  end if;
  select * into r from app.alert_rule where rule = 'card_payment_refused' and enabled;
  if r.rule is not null then
    insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, r.rule, r.tier, v_title, left(v_detail, 400), v_url, r.grp
      from app.staff s where s.active and not app.is_agent(s.id) and (s.role = any (r.who) or (s.owner and 'admin' = any (r.who)));
  end if;
  return jsonb_build_object('alerted', true, 'title', v_title, 'detail', v_detail, 'url', v_url,
    'to', coalesce((select jsonb_agg(s.email order by s.email) from app.staff s where s.active and not app.is_agent(s.id) and (s.role = 'admin' or s.owner)), '[]'::jsonb));
end $$;

-- the reference was paid, or it ended: its To do closes, and a later refusal alerts at once
create function app.card_refused_done(p_key text) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_n integer;
begin
  update app.todo set done_at = now() where source = 'card_refused:' || p_key and done_at is null;
  get diagnostics v_n = row_count;
  delete from app.card_refused where key = p_key;
  return v_n;
end $$;

revoke all on function app.card_payment_refused(jsonb, timestamptz), app.card_refused_done(text) from public, anon, authenticated, service_role;

-- the kit's payment ledger closes it: only a database whose app.payment has a reference gets the trigger
do $do$
begin
  if exists (select 1 from pg_attribute where attrelid = to_regclass('app.payment') and attname = 'reference' and not attisdropped)
     and exists (select 1 from pg_attribute where attrelid = to_regclass('app.payment') and attname = 'kind' and not attisdropped) then
    create function app.card_refused_paid() returns trigger language plpgsql set search_path = app, pg_temp as $$
    begin
      if tg_op = 'UPDATE' and old.status = new.status then return null; end if;   -- an old payment recorded again pays nothing new
      perform app.card_refused_done(new.reference);
      return null;
    exception when others then
      raise warning 'card_refused_paid: the To do of % was not closed: %', new.reference, sqlerrm;   -- a payment is never lost to this
      return null;
    end $$;
    revoke all on function app.card_refused_paid() from public, anon, authenticated, service_role;
    -- money taken, or a hold the customer placed. Not: a card only saved, a charge authorized and not taken yet, a hold
    -- placed on the saved card, or a hold captured later (it was placed before the refusal)
    create trigger payment_card_refused_done after insert or update of status on app.payment for each row
      when ((new.status = 'succeeded' and new.kind in ('charge', 'manual')) or (new.status = 'authorized' and new.kind = 'hold' and not new.off_session))
      execute function app.card_refused_paid();
  end if;
end $do$;

-- where the Admin's inbox is quiet (admin-email-quiet.sql.tmpl), this email goes at once and not in the daily one: send it
-- with the template code card_payment_refused
do $do$
begin
  if to_regclass('app.admin_email_rule') is not null then
    insert into app.admin_email_rule (template, mode, label) values ('card_payment_refused', 'now', 'A customer cannot pay by card') on conflict (template) do nothing;
  end if;
end $do$;
-- the Admins' email, in our template, from the same call: at most once every 30 minutes a reference
insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('card_payment_refused', 'staff', 'staff', 'A customer cannot pay by card', 'The card processor refused to open a payment.', false);
create function app.card_refused_tell(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app.card_payment_refused(p); a text;
begin
  for a in select jsonb_array_elements_text(coalesce(v -> 'to', '[]'::jsonb)) loop
    perform app.notify('card_payment_refused', a, jsonb_build_object('title', v ->> 'title', 'detail', v ->> 'detail', 'url', v ->> 'url'));
  end loop;
  -- the emails are queued here: the site gets an empty list, which it reads as nobody left to write to
  return case when v ? 'to' then jsonb_set(v, '{to}', '[]') else v end;
end $$;
revoke all on function app.card_refused_tell(jsonb) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'kit_payout_awx_due' then$old$, $new$    when 'kit_card_payment_refused' then return app.card_refused_tell(p -> 'p');
    when 'kit_payout_awx_fit' then return app.payout_awx_fit(p -> 'p');
    when 'kit_payout_awx_due' then$new$);

-- ---------------------------------------------------------------- 6 unlinked payments keep only what needs a person
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure,
  $old$    return jsonb_build_object('known', true, 'payment_id', v_row.id);$old$,
  $new$    update app.payment_unlinked set status = p ->> 'status', resolution = 'linked', payment_id = v_row.id, resolved_at = now()
      where intent_id = p ->> 'id' and resolution is null;
    return jsonb_build_object('known', true, 'payment_id', v_row.id);$new$);
select pg_temp.patch_fn('app.payment_intent_event(jsonb)'::regprocedure,
  $old$  if coalesce((p ->> 'setup')::boolean, false) or p ->> 'status' not in ('succeeded', 'requires_capture') then return$old$,
  $new$  if p ->> 'status' = 'canceled' then
    update app.payment_unlinked set status = 'canceled', resolution = 'ignored', resolved_at = now() where intent_id = p ->> 'id' and resolution is null;
  end if;
  if coalesce((p ->> 'setup')::boolean, false) or p ->> 'status' not in ('succeeded', 'requires_capture') then return$new$);
-- the ones already recorded leave the list now
update app.payment_unlinked u set resolution = 'linked', payment_id = p.id, resolved_at = now()
  from app.payment p where p.intent_id = u.intent_id and u.resolution is null;

-- ---------------------------------------------------------------- 7 chat-waiting
create function app.message_is_closing(p_body text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(coalesce(p_body, ''), '[^[:alnum:]]+', ' ', 'g')) ~
    '^ *((ok|okay|k|kk|alright|all right|great|perfect|cool|awesome|got it|sounds good|no problem|thanks|thank you|thank u|thx|ty|so much|a lot|very much|will do|bye|have a (good|great|nice) (day|night|one)) *)+$'
$$;
revoke all on function app.message_is_closing(text) from public, anon, authenticated;
grant execute on function app.message_is_closing(text) to service_role;

select pg_temp.patch_fn('app.chat_visitor_message(text, text)'::regprocedure,
  $old$    'name', c.name, 'email', c.email,$old$,
  $new$    'facts_only', c.status = 'waiting' and not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff' and m.at > now() - interval '30 minutes'),
    'name', c.name, 'email', c.email,$new$);

select pg_temp.patch_fn('app.chat_ai_reply(text, jsonb)'::regprocedure,
  $old$  if c.status <> 'ai' or$old$,
  $new$  if (c.status <> 'ai' and not (c.status = 'waiting' and coalesce((p ->> 'facts_only')::boolean, false))) or$new$);
select pg_temp.patch_fn('app.chat_ai_reply(text, jsonb)'::regprocedure,
  $old$coalesce(p -> 'meta', '{}'::jsonb)) returning$old$,
  $new$coalesce(p -> 'meta', '{}'::jsonb) || case when c.status = 'waiting' then '{"waiting": true}'::jsonb else '{}'::jsonb end) returning$new$);

-- the newest message that asks something, after the last word of a person
select pg_temp.patch_fn('app.chat_inbox(uuid, jsonb)'::regprocedure,
  $old$c.last_visitor_at is not null and c.last_visitor_at >= coalesce((select max(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'), '-infinity')$old$,
  $new$c.last_visitor_at is not null and exists (select 1 from app.chat_message v where v.conversation_id = c.id and v.sender = 'visitor' and not app.message_is_closing(v.body)
          and v.at >= coalesce((select max(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'), '-infinity'))$new$);

do $$ begin
  if to_regprocedure('app.reply_watch_row()') is not null then
    perform pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
      $old$or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) then$old$,
      $new$or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) or coalesce((r -> 'meta' ->> 'waiting')::boolean, false) then$new$);
    perform pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
      $old$  if v_who = any (string_to_array(tg_argv[3], ',')) then$old$,
      $new$  if v_who = any (string_to_array(tg_argv[3], ',')) then
    if app.message_is_closing(r ->> 'body') then return new; end if;$new$);
  end if;
end $$;

-- ---------------------------------------------------------------- 8 a new academy section
create table app.academy_excused (
  staff_id   uuid not null references app.staff (id) on delete cascade,
  section_id uuid not null references app.academy_section (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (staff_id, section_id)
);
create index academy_excused_section on app.academy_excused (section_id);
comment on table app.academy_excused is 'Sections added to a path after this person had finished it: the academy gate does not ask for them.';
alter table app.academy_excused enable row level security;
revoke all on app.academy_excused from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.learn_gate(uuid)'::regprocedure,
  $old$and a.section_id = ps.section_id and a.passed)))$old$,
  $new$and a.section_id = ps.section_id and a.passed)
       and not exists (select 1 from app.academy_excused x where x.staff_id = p_staff and x.section_id = ps.section_id)))$new$);

select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure, $old$v_i integer;$old$, $new$v_i integer; v_done uuid[];$new$);
select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure,
  $old$  delete from app.academy_path where code not in ($old$,
  $new$  -- who has finished, before the paths change
  select coalesce(array_agg(s.id), '{}') into v_done from app.staff s
   where exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code where s.role = any (p.roles))
     and not exists (select 1 from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code
                      where s.role = any (p.roles)
                        and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)
                        and not exists (select 1 from app.academy_excused x where x.staff_id = s.id and x.section_id = ps.section_id));
  delete from app.academy_path where code not in ($new$);
select pg_temp.patch_fn('app.learn_seed(jsonb)'::regprocedure,
  $old$  return jsonb_build_object('guides', (select count(*) from app.guide), 'sections',$old$,
  $new$  insert into app.academy_excused (staff_id, section_id)
  select distinct s.id, ps.section_id from app.staff s join app.academy_path p on s.role = any (p.roles) join app.academy_path_section ps on ps.path_code = p.code
   where s.id = any (v_done) and not exists (select 1 from app.academy_attempt a where a.staff_id = s.id and a.section_id = ps.section_id and a.passed)
  on conflict do nothing;
  return jsonb_build_object('guides', (select count(*) from app.guide), 'sections',$new$);

update app.schema_marker set version = 101, applied_at = now();
