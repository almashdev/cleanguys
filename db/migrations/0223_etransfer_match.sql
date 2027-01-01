-- 0223 e-Transfers are matched to what a client owes: by the code, then the site's AI, then a person (REQ-150).
-- It records by itself only when an owner turns that on. Also: a deposit can be recorded before the quote is booked, Finance says when an
-- e-Transfer did not work, and puts a payment right, moves it or takes it back. The crew's pay never changes with it.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_etransfer_match.sql.
-- Bank receipts (REQ-112, REQ-1354): every Interac e-Transfer notice the business receives, paired with what a
-- customer owes. The reading and the matching are the kit's (sql/bank-receipts.sql.tmpl); what CleanGuys owes and records is further down.
--
-- MONEY RULE. A payment is recorded by itself only when an owner switched it on AND the email carries Interac's own signature
-- AND the money is deposited AND it has a bank reference AND exactly one open amount fits: its number in the message and no more
-- than is owed, or (no number at all) the sender's full name and exactly the amount owed or one of its parts. A number we do not
-- know never falls back to a name. A payment a person recorded already is not recorded again. Up to $1 above what is owed counts as
-- what is owed, with the number or the full name, when no amount fits exactly: what is owed is recorded, the rest is kept in extra_cents.
-- WHO DECIDES (REQ-136, REQ-1468): the code first. After 4 minutes the site's AI may NAME an order (src/payments/
-- etransfer-judge.ts); app._bank_pick checks it and records or refuses. Then a To do for Finance: the finance agent takes it like any
-- other, reads the orders it names and leaves a note. An agent never records money. A person decides last.
create table app.bank_receipt (
  id             uuid primary key default gen_random_uuid(),
  ref            text not null unique check (length(ref) between 3 and 300),
  amount_cents   bigint not null check (amount_cents between 1 and 10000000),
  sender_name    text check (length(sender_name) <= 120),
  memo           text check (length(memo) <= 400),
  bank_reference text unique check (bank_reference ~ '^[A-Z0-9]{6,40}$'),
  sent_at        timestamptz not null,
  verified       boolean not null default false,
  sender_check   text check (length(sender_check) <= 200),
  deposited      boolean not null default false,
  received_at    timestamptz not null default now(),
  status         text not null default 'new' check (status in ('new', 'recorded', 'ignored')),
  item           text,
  payment_ref    text unique,
  how            text check (how in ('by itself', 'by the site''s AI', 'by a person', 'recorded before')),
  note           text check (length(note) <= 500),
  asked_at       timestamptz,
  extra_cents    bigint not null default 0 check (extra_cents between 0 and 100),
  payer_of       text, -- the customer it was for, as app._bank_name writes it: who paid for one customer before is known
  ai_at          timestamptz, -- when the site's AI was done with it: it named one, none, or did not answer
  ai_said        text check (length(ai_said) <= 500),
  settled_by     uuid,
  settled_at     timestamptz,
  check ((status = 'recorded') = (payment_ref is not null)),
  check ((status = 'new') = (settled_at is null))
);
create index bank_receipt_new on app.bank_receipt (received_at) where status = 'new';
create index bank_receipt_sender on app.bank_receipt (lower(sender_name)) where status = 'recorded';
create table app.bank_receipt_setting (
  only_one   boolean primary key default true check (only_one),
  by_itself  boolean not null default false,
  changed_by uuid,
  changed_at timestamptz
);
insert into app.bank_receipt_setting default values;
alter table app.bank_receipt enable row level security;
alter table app.bank_receipt_setting enable row level security;
revoke all on app.bank_receipt, app.bank_receipt_setting from public, anon, authenticated;

-- ---- the business writes these again with its own tables (same signatures)
-- what can be paid now: one row for each open amount. parts: the amounts it may be paid in, when it has parts.
create function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::bigint[], null::text where false $$;
-- e-Transfers and bank payments people recorded by hand since that day
create function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text[], null::bigint, null::date, null::text, null::text where false $$;
-- Record it the way a person would and answer the payment's own id. It locks the item, checks again what is owed, and raises when
-- it does not fit. The payment keeps the bank reference, and _bank_paid gives it back. p_staff is null when it is recorded by itself.
create function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$ begin raise exception 'This business does not record bank payments here yet.' using errcode = 'P0001'; end $$;
-- What was written with the customer of one item between two moments: mine is true when WE wrote it. Facts to weigh, never proof by itself.
create function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$ select null::timestamptz, null::boolean, null::text where false $$;
create function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (title, priority, source) select p_title || ' ' || p_detail, 1, 'bank_receipt:' || p_ref
   where not exists (select 1 from app.todo where source = 'bank_receipt:' || p_ref and done_at is null) $$;
create function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now() where source = 'bank_receipt:' || p_ref and done_at is null $$;

-- ---- reading a message and a name
-- the numbers in a message: written below with this site's tables
create function app._bank_numbers(p_text text) returns text[] language sql stable set search_path = pg_catalog, pg_temp as $$ select '{}'::text[] $$;
-- the words of a name in one order, without accents or marks; null when it is not a full name
create function app._bank_name(p_name text) returns text
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when count(*) >= 2 then string_agg(w, ' ' order by w) end
    from regexp_split_to_table(regexp_replace(translate(lower(coalesce(p_name, '')), 'àâäáãéèêëíîïóôöõúùûüçñ''.', 'aaaaaeeeeiiioooouuuucn'), '[^a-z]+', ' ', 'g'), ' ') w where w <> '' $$;

-- payments a person recorded by hand that may be this one: the same amount for the same number or person, not tied to an email
create function app._bank_hand(r app.bank_receipt) returns table (item text, number text, bank_ref text, paid_on date, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select p.item, p.number, p.bank_ref, p.paid_on, p.payment_ref from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 3) p
   where p.amount_cents = r.amount_cents
     and upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')) is distinct from r.bank_reference
     and not exists (select 1 from app.bank_receipt b where b.payment_ref = p.payment_ref)
     and (regexp_replace(upper(p.number), '[^A-Z0-9]', '', 'g') = any (app._bank_numbers(r.memo)) or exists (select 1 from unnest(p.names) n where app._bank_name(n) = app._bank_name(r.sender_name))) $$;
create function app._bank_by_hand(r app.bank_receipt) returns int
language sql stable set search_path = app, pg_temp as $$ select count(*)::int from app._bank_hand(r) $$;

-- Written down by hand around that day or later for this customer, with no bank email of its own: it may be this money with another amount, day or
-- order. Then nothing is recorded without a person. Null when there is none.
create function app._bank_typed(r app.bank_receipt, p_number text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select '$' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || coalesce(' on ' || p.number, '') from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 5) p
   where (p.number = p_number or exists (select 1 from unnest(p.names) a join unnest(p_names) b on app._bank_name(a) = app._bank_name(b)))
     and not exists (select 1 from app.bank_receipt x where x.payment_ref = p.payment_ref or x.bank_reference = nullif(upper(regexp_replace(coalesce(p.bank_ref, ''), '[^A-Za-z0-9]', '', 'g')), ''))
   order by abs(p.amount_cents - r.amount_cents) limit 1 $$;
-- one of these customers, when the sender's earlier e-Transfers were for that one customer and nobody else
create function app._bank_payer(r app.bank_receipt, p_names text[]) returns boolean
language sql stable set search_path = app, pg_temp as $$
  select coalesce(count(distinct x.payer_of) = 1 and bool_and(x.payer_of = any (select app._bank_name(n) from unnest(p_names) n)), false)
    from app.bank_receipt x where x.status = 'recorded' and x.verified and x.payer_of is not null and x.id <> r.id
     and app._bank_name(r.sender_name) is not null and lower(x.sender_name) = lower(r.sender_name) $$;

-- Every open amount this receipt may be for, with the signs that tie it. over: what was sent above what is owed (0: exact, or a part).
-- quoted, said and timing come from the customer's OWN words (quoted: names the amount as money within three days; said: within a day;
-- timing: they wrote at all around then, which proves nothing and is only shown).
create function app._bank_candidates(r app.bank_receipt) returns table (item text, number text, url text, names text[], owed_cents bigint, by_number boolean, name_full boolean, name_part boolean, quoted boolean, said boolean, timing boolean, fits boolean, over bigint, signs int, why text)
language sql stable set search_path = app, pg_temp as $$
  with o as (
    select x.*, coalesce(regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = any (app._bank_numbers(r.memo)), false) as num, exists (select 1 from unnest(x.names) n where app._bank_name(n) = app._bank_name(r.sender_name)) or r.amount_cents = x.owed_cents and app._bank_payer(r, x.names) as nf,
      exists (select 1 from unnest(x.names) n, regexp_split_to_table(regexp_replace(lower(n), '[^a-z]+', ' ', 'g'), ' ') w where length(w) >= 3 and w not in ('inc', 'ltd', 'corp', 'limited', 'company', 'group', 'services', 'the', 'and') and w = any (regexp_split_to_array(regexp_replace(lower(coalesce(r.sender_name, '')), '[^a-z]+', ' ', 'g'), ' '))) as np,
      r.amount_cents = x.owed_cents or coalesce(r.amount_cents = any (x.parts) and r.amount_cents <= x.owed_cents, false) as ex
      from app._bank_owed() x where x.owed_cents > 0),
  k as (
    select o.*, (r.amount_cents - o.owed_cents) as ov, w.quoted as q, w.said as sd, w.timing as t from o
      cross join lateral (select coalesce(bool_or(hit), false) as quoted, coalesce(bool_or(hit and z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as said, coalesce(bool_or(z.at between r.sent_at - interval '24 hours' and r.sent_at + interval '2 hours'), false) as timing
        from (select a.at, a.body ~* replace('(\$ ?AMT|(sent|send|sending|pay|paid|payment|transfer|transferred|transfered) [^0-9.]{0,30}AMT|(^|[^0-9.,])AMT ?(\$|dollars|bucks|cad))($|[^0-9.,]|[.,]($|[^0-9]))', 'AMT', regexp_replace((r.amount_cents / 100)::text, '(\d)(\d{3})$', '\1,?\2') || case when r.amount_cents % 100 = 0 then '(\.00)?' else '\.' || lpad((r.amount_cents % 100)::text, 2, '0') end) as hit
                from app._bank_words(o.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') a where not a.mine) z) w
     where o.num or o.nf or o.np or o.ex or w.quoted)
  select k.item, k.number, k.url, k.names, k.owed_cents, k.num, k.nf, k.np, k.q, k.sd, k.t, k.ex or k.ov between 1 and 100, greatest(k.ov, 0), k.np::int + k.q::int + k.ex::int,
    concat_ws(', ', case when k.num then 'its number is in the message' end, case when k.nf then 'the sender is known as this customer' when k.np then 'the sender shares a name with this customer' end,
      case when k.ex then 'the amount is what is owed' when k.ov between 1 and 100 then 'the amount is $' || to_char(k.ov / 100.0, 'FM0.00') || ' over what is owed' when k.ov > 0 then 'the amount is more than is owed' else 'the amount is less than is owed' end,
      case when k.q then 'the customer wrote this amount to us' when k.t then 'the customer wrote to us around that time' end) from k $$;

-- the sender is somebody else we know: the customer of another open amount that this fits
create function app._bank_someone_else(r app.bank_receipt, p_item text, p_names text[]) returns text
language sql stable set search_path = app, pg_temp as $$
  select coalesce(k.number, 'another order') from app._bank_candidates(r) k where k.item <> p_item and k.name_full and k.fits and not coalesce(k.names && p_names, false) order by k.over limit 1 $$;

-- What fits this receipt: {do: record | already | ask, item, number, url, payment_ref, why}. Changes nothing.
create function app._bank_judge(r app.bank_receipt) returns jsonb
language plpgsql stable set search_path = app, pg_temp as $$
declare v_nums text[] := app._bank_numbers(r.memo); v_day date := (r.sent_at at time zone 'America/Toronto')::date; v_n int; v record; o record; v_fit jsonb; v_who text;
begin
  -- a person recorded it before the email was read
  if r.bank_reference is not null then
    select p.* into v from app._bank_paid(v_day - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference limit 1;
    if found then
      if v.amount_cents = r.amount_cents and not exists (select 1 from app.bank_receipt b where b.payment_ref = v.payment_ref) then
        return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref);
      end if;
      return jsonb_build_object('do', 'ask', 'why', 'A payment with this bank reference is recorded already, and it does not match this one.');
    end if;
  end if;
  if cardinality(v_nums) > 1 then return jsonb_build_object('do', 'ask', 'why', 'The message names more than one number.'); end if;
  if cardinality(v_nums) = 1 then
    select count(*) over () as n, x.* into o from app._bank_owed() x where regexp_replace(upper(x.number), '[^A-Z0-9]', '', 'g') = v_nums[1] and x.owed_cents > 0 limit 1;
  else
    -- an exact amount wins over one that is up to $1 below what was sent
    select count(*) over () as n, k.* into o from app._bank_candidates(r) k where k.name_full and k.fits
       and (k.over = 0 or not exists (select 1 from app._bank_candidates(r) e where e.name_full and e.fits and e.over = 0)) limit 1;
  end if;
  if o.item is not null and o.n = 1 then v_fit := jsonb_build_object('item', o.item, 'number', o.number, 'url', o.url); end if;
  -- Recorded by hand, not tied to an email yet. It is this payment for certain only when it has no reference of its own, was
  -- recorded on the day it arrived or later, and nothing else is owed there. Every other likeness is a question for a person.
  v_n := app._bank_by_hand(r);
  if v_n = 1 and o.item is null then
    select p.* into v from app._bank_hand(r) p where nullif(btrim(p.bank_ref), '') is null and p.paid_on >= v_day;
    if v.payment_ref is not null then return jsonb_build_object('do', 'already', 'item', v.item, 'number', v.number, 'payment_ref', v.payment_ref); end if;
  end if;
  if v_n > 0 then
    return jsonb_build_object('do', 'ask', 'why', 'A person recorded the same amount by hand. It may be this payment.') || coalesce(v_fit, '{}');
  end if;
  if o.item is null then
    return jsonb_build_object('do', 'ask', 'why', case when cardinality(v_nums) = 1 then 'The number in the message is not waiting for a payment.' else 'No open amount fits the sender and the amount.' end);
  elsif o.n > 1 then
    return jsonb_build_object('do', 'ask', 'why', 'It fits more than one open amount.');
  elsif cardinality(v_nums) = 1 and r.amount_cents > o.owed_cents + 100 then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'It is more than what is owed.');
  elsif cardinality(v_nums) = 0 and r.memo ~ '[0-9]{3,}' then
    return v_fit || jsonb_build_object('do', 'ask', 'why', 'The message has a number we do not know.');
  end if;
  v_who := app._bank_typed(r, o.number, o.names);
  if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', v_who || ' was written down by hand around that day, with no bank email of its own. It may be this payment.'); end if;
  if cardinality(v_nums) = 1 and not coalesce((select k.name_full from app._bank_candidates(r) k where k.item = o.item), false) then
    v_who := app._bank_someone_else(r, o.item, o.names);
    if v_who is not null then return v_fit || jsonb_build_object('do', 'ask', 'why', 'The sender is the customer of ' || v_who || ', which this amount fits too.'); end if;
  end if;
  return v_fit || jsonb_build_object('do', 'record');
end $$;

-- What stops it from being recorded without a person: null when nothing does. Once a person was asked, or five days after it was sent, only
-- a person records it: by then they may have written it down elsewhere, and a new order may fit old money.
create function app._bank_missing(r app.bank_receipt) returns text
language sql stable set search_path = app, pg_temp as $$
  select case when not r.verified then case when r.sender_check like 'The email is more than%' then r.sender_check else 'It is not proven that this email is from Interac.' end
    when not r.deposited then 'The e-Transfer still has to be accepted.'
    when r.bank_reference is null then case when r.sender_check like 'Its bank reference%' then r.sender_check || ' Look there first.' else 'The email has no bank reference.' end
    when not (select by_itself from app.bank_receipt_setting) then 'Recording by itself is off.'
    when r.asked_at is not null or r.sent_at < now() - interval '5 days' then 'A person decides this one.' end $$;

create function app._bank_unproven_close() returns void
language plpgsql set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.bank_receipt where status = 'new' and not verified) then perform app._bank_todo_close('unproven'); end if;
end $$;

-- Records one receipt on one item: never more than is owed, up to $1 above it is kept beside the payment.
create function app._bank_write(r app.bank_receipt, p_item text, p_how text, p_note text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare o record; v_pay text; v_extra bigint;
begin
  select x.* into o from app._bank_owed() x where x.item = p_item limit 1;
  if o.item is null then raise exception 'It is not owed any more.' using errcode = 'P0001'; end if;
  v_extra := greatest(r.amount_cents - o.owed_cents, 0);
  if v_extra > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  v_pay := app._bank_record(p_item, r.amount_cents - v_extra, (r.sent_at at time zone 'America/Toronto')::date, r.bank_reference, p_staff);
  if v_pay is null then raise exception 'The payment was not recorded.' using errcode = 'P0001'; end if;
  update app.bank_receipt set status = 'recorded', item = p_item, payment_ref = v_pay, how = p_how, note = left(p_note, 500), extra_cents = v_extra, payer_of = app._bank_name(o.names[1]), settled_by = p_staff, settled_at = now() where id = r.id;
  return v_pay;
end $$;

-- Pair one receipt. One at a time in the whole business, so two emails can never both pay the same amount.
create function app._bank_pair(p_id uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_pay text;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then return r.status; end if;
  j := app._bank_judge(r);
  if j ->> 'do' = 'already' and r.verified then
    update app.bank_receipt set status = 'recorded', item = j ->> 'item', payment_ref = j ->> 'payment_ref', how = 'recorded before', note = null, settled_at = now() where id = r.id;
  elsif j ->> 'do' = 'record' and app._bank_missing(r) is null then
    begin
      v_pay := app._bank_write(r, j ->> 'item', 'by itself', null, null);
      -- a person may have recorded it between the look and the lock on the order
      if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
    exception when others then
      update app.bank_receipt set note = left('It could not be recorded: ' || sqlerrm, 500) where id = r.id;
      return 'new';
    end;
    insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_itself', r.id::text, jsonb_build_object('item', j ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  else
    update app.bank_receipt set note = concat_ws(' ', j ->> 'why', app._bank_missing(r)) where id = r.id;
    return 'new';
  end if;
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return 'recorded';
end $$;

-- The site's AI named an order. It decides nothing: recorded with these checks, or refused with the reason. A shared first name, an amount
-- alone, or words WE wrote are no proof.
create function app._bank_pick(p_id uuid, p_item text, p_why text) returns text
language plpgsql set search_path = app, pg_temp as $$
declare r app.bank_receipt; k record; v text; v_pay text; v_why text := left(btrim(regexp_replace(coalesce(p_why, ''), '\s+', ' ', 'g')), 160);
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = p_id for update;
  if r.id is null or r.status <> 'new' then raise exception 'It is settled already.' using errcode = 'P0001'; end if;
  v := app._bank_missing(r);
  if v is not null then raise exception '%', v using errcode = 'P0001'; end if;
  if length(v_why) < 10 then raise exception 'It gave no reason.' using errcode = 'P0001'; end if;
  select x.* into k from app._bank_candidates(r) x where x.item = p_item;
  if k.item is null then raise exception 'Nothing ties it to that order.' using errcode = 'P0001'; end if;
  if cardinality(app._bank_numbers(r.memo)) > 1 or not k.by_number and (cardinality(app._bank_numbers(r.memo)) = 1 or r.memo ~ '[0-9]{3,}') then raise exception 'The message names another number.' using errcode = 'P0001'; end if;
  if r.bank_reference is not null and exists (select 1 from app._bank_paid((r.sent_at at time zone 'America/Toronto')::date - 60) p where upper(regexp_replace(p.bank_ref, '[^A-Za-z0-9]', '', 'g')) = r.bank_reference) then raise exception 'Its bank reference is on a payment already.' using errcode = 'P0001'; end if;
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount by hand.' using errcode = 'P0001'; end if;
  v := app._bank_typed(r, k.number, k.names);
  if v is not null then raise exception '% was written down by hand around that day, with no bank email of its own.', v using errcode = 'P0001'; end if;
  if k.over > 100 then raise exception 'It is more than what is owed.' using errcode = 'P0001'; end if;
  if not (k.by_number or k.name_full) then
    if k.over > 0 or not k.fits then raise exception 'Without the name or the number the amount must be exact.' using errcode = 'P0001'; end if;
    if not (k.name_part and k.quoted) then raise exception 'It needs a shared name and the customer''s own words about this amount (found: %).', k.why using errcode = 'P0001'; end if;
    select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.fits and x.over = 0 and not k.said limit 1;
    if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  elsif not k.fits and not k.by_number and not k.said then raise exception 'It is not the amount owed, and the customer did not write that they send this much.' using errcode = 'P0001';
  end if;
  if not k.name_full then
    v := app._bank_someone_else(r, k.item, k.names);
    if v is not null then raise exception 'The sender is the customer of %.', v using errcode = 'P0001'; end if;
  end if;
  select coalesce(x.number, 'Another order') into v from app._bank_candidates(r) x where x.item <> k.item and x.over <= 100 and (x.by_number, x.name_full, x.signs) >= (k.by_number, k.name_full, k.signs) limit 1;
  if v is not null then raise exception '% fits as well.', v using errcode = 'P0001'; end if;
  v_pay := app._bank_write(r, k.item, 'by the site''s AI', v_why || ' (' || k.why || ')', null);
  if app._bank_by_hand(r) > 0 then raise exception 'A person recorded the same amount just now.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values ('system', 'bank_receipt.by_ai', r.id::text, jsonb_build_object('item', k.item, 'payment', v_pay, 'amount_cents', r.amount_cents, 'why', v_why));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return v_pay;
end $$;

-- What waits for the site's AI, with everything it may choose from. Proven ones only, between minute 4 and 20.
create function app.bank_receipt_ai_due() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'sender', r.sender_name, 'amount_cents', r.amount_cents, 'message', r.memo, 'sent', to_char(r.sent_at at time zone 'America/Toronto', 'Mon FMDD HH24:MI'), 'code', r.note, 'orders', c.list)), '[]')
    from (select * from app.bank_receipt b where b.status = 'new' and b.ai_at is null and b.asked_at is null and app._bank_missing(b) is null and b.received_at between now() - interval '20 minutes' and now() - interval '4 minutes' order by b.received_at limit 5) r
    cross join lateral (select jsonb_agg(jsonb_build_object('order', k.number, 'customer', k.names[1], 'owed_cents', k.owed_cents, 'found', k.why,
        'words', (select jsonb_agg(to_char(w.at at time zone 'America/Toronto', 'Mon FMDD HH24:MI') || case when w.mine then ' us: ' else ' customer: ' end || left(w.body, 240) order by w.at)
                    from (select * from app._bank_words(k.item, r.sent_at - interval '72 hours', r.sent_at + interval '2 hours') order by at desc limit 10) w)) order by k.by_number desc, k.name_full desc, k.signs desc) as list
      from (select * from app._bank_candidates(r::app.bank_receipt) x where x.over <= 100 order by x.by_number desc, x.name_full desc, x.signs desc limit 10) k) c
   where c.list is not null $$;
-- p: id, order (the number it named, or null), why.
create function app.bank_receipt_ai_said(p jsonb) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v_items text[]; v_said text; v_ok boolean := false;
begin
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null or r.status <> 'new' or r.ai_at is not null then return false; end if;
  select array_agg(x.item) into v_items from app._bank_owed() x where x.number = p ->> 'order';
  if cardinality(v_items) = 1 then
    begin perform app._bank_pick(r.id, v_items[1], p ->> 'why'); v_ok := true; v_said := p ->> 'order';
    exception when others then v_said := (p ->> 'order') || ' looked right to the site''s AI, and was not recorded: ' || sqlerrm; end;
  elsif v_items is not null then v_said := (p ->> 'order') || ' has more than one open amount.';
  else v_said := coalesce('The site''s AI: ' || nullif(btrim(p ->> 'why'), ''), 'The site''s AI found no clear order.');
  end if;
  update app.bank_receipt set ai_at = now(), ai_said = left(v_said, 500) where id = r.id;
  return v_ok;
end $$;

-- An email arrived. p: ref (its message id), amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited.
create function app.bank_receipt_take(p jsonb) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; v app.bank_receipt; v_sent timestamptz := least(coalesce((p ->> 'sent_at')::timestamptz, now()), now());
begin
  v.ref := left(p ->> 'ref', 300); v.amount_cents := (p ->> 'amount_cents')::bigint; v.sender_name := nullif(left(btrim(p ->> 'sender_name'), 120), ''); v.memo := nullif(left(btrim(p ->> 'memo'), 400), '');
  v.bank_reference := nullif(left(regexp_replace(upper(coalesce(p ->> 'bank_reference', '')), '[^A-Z0-9]', '', 'g'), 40), ''); v.verified := coalesce((p ->> 'verified')::boolean, false); v.deposited := coalesce((p ->> 'deposited')::boolean, false);
  if length(v.bank_reference) < 6 then v.bank_reference := null; end if;
  v.sender_check := left(p ->> 'sender_check', 200);
  -- never by itself: a person looks at the date first
  if v_sent < now() - interval '30 days' then v.verified := false; v.sender_check := 'The email is more than 30 days old.'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where ref = v.ref;
  if r.id is not null then return 'repeat'; end if;
  -- Interac writes twice about one transfer (sent, then deposited). Only a proven email changes a receipt we have.
  select * into r from app.bank_receipt where bank_reference = v.bank_reference for update;
  if r.id is not null then
    -- closed by a person as not real: the real one opens it again
    if not v.verified or r.status = 'recorded' or (r.status = 'ignored' and r.verified and (r.deposited or not v.deposited)) then return 'repeat'; end if;
    if not r.verified then
      update app.bank_receipt set status = 'new', how = null, note = null, settled_by = null, settled_at = null, asked_at = null, received_at = now(), ref = v.ref, amount_cents = v.amount_cents, sender_name = v.sender_name, memo = v.memo, sent_at = v_sent, verified = true, sender_check = v.sender_check, deposited = v.deposited where id = r.id;
    elsif r.amount_cents = v.amount_cents then
      -- accepted now: looked at again from the start
      update app.bank_receipt set status = 'new', how = null, settled_by = null, settled_at = null, asked_at = case when v.deposited and not r.deposited then null else asked_at end, received_at = case when v.deposited and not r.deposited then now() else received_at end, deposited = r.deposited or v.deposited, memo = coalesce(r.memo, v.memo), sender_name = coalesce(r.sender_name, v.sender_name) where id = r.id;
    else -- the same reference with another amount: kept without it, for a person
      insert into app.bank_receipt (ref, amount_cents, sender_name, memo, sent_at, verified, sender_check, deposited) values (v.ref, v.amount_cents, v.sender_name, v.memo, v_sent, true, 'Its bank reference is on another receipt.', v.deposited) returning * into r;
    end if;
  else
    insert into app.bank_receipt (ref, amount_cents, sender_name, memo, bank_reference, sent_at, verified, sender_check, deposited)
    values (v.ref, v.amount_cents, v.sender_name, v.memo, v.bank_reference, v_sent, v.verified, v.sender_check, v.deposited) returning * into r;
  end if;
  return app._bank_pair(r.id);
end $$;

-- Every few minutes: pair again what waits, then ask a person about each one that waited ten minutes. Emails that are not proven
-- share one To do, so nobody can fill the list with false ones.
create function app.bank_receipt_tick() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; j jsonb; v_done int := 0; v_asked int := 0; v_new int;
begin
  for r in select * from app.bank_receipt where status = 'new' order by asked_at is null desc, verified desc, received_at limit 200 loop
    if app._bank_pair(r.id) = 'recorded' then v_done := v_done + 1; continue; end if;
    -- asked again once a day: a To do that somebody closed without settling it comes back (app._bank_todo does nothing while one is open)
    if r.asked_at > now() - interval '1 day' or r.received_at > now() - interval '10 minutes' then continue; end if;
    select * into r from app.bank_receipt where id = r.id;
    -- the site's AI looks first, when there is an order to choose from
    if r.ai_at is null and app._bank_missing(r) is null and r.received_at > now() - interval '20 minutes' and exists (select 1 from app._bank_candidates(r) k where k.over <= 100) then continue; end if;
    if r.verified then
      j := app._bank_judge(r);
      perform app._bank_todo(r.id::text, case when r.deposited then 'Record' else 'Accept' end || ' the e-Transfer of $' || to_char(r.amount_cents / 100.0, 'FM999999990.00') || coalesce(' for ' || (j ->> 'number'), '') || '.',
        concat_ws(' ', r.note, r.ai_said, 'It may be: ' || (select string_agg(k.number || ' (' || k.why || ')', '; ' order by k.by_number desc, k.name_full desc, k.signs desc) from (select * from app._bank_candidates(r) x order by x.by_number desc, x.name_full desc, x.signs desc limit 3) k) || '.'));
    else
      perform app._bank_todo('unproven', 'Look at the e-Transfer emails that are not proven to be from Interac.', 'Check the bank account first. Record only money that is there.');
    end if;
    update app.bank_receipt set asked_at = now() where id = r.id;
    v_asked := v_asked + 1;
  end loop;
  select count(*) into v_new from app.bank_receipt where status = 'new';
  return jsonb_build_object('recorded', v_done, 'asked', v_asked, 'waiting', v_new);
end $$;

-- An owner, an Admin or Finance: a person, never an agent.
create function app._bank_may(p_staff uuid) returns boolean
language sql stable set search_path = app, pg_temp as $$
  select exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null and (s.owner or exists (select 1 from app.manual_payment_limit l where l.role = s.role))) and not app.is_agent(p_staff) $$;

-- A person settles one. p: id, do = record (item) or ignore (note).
create function app.bank_receipt_settle(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.bank_receipt; o record; v_pay text; v_note text := nullif(left(btrim(p ->> 'note'), 500), '');
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  select * into r from app.bank_receipt where id = (p ->> 'id')::uuid for update;
  if r.id is null then raise exception 'There is no such e-Transfer.' using errcode = 'P0002'; end if;
  if r.status <> 'new' then raise exception 'This e-Transfer is settled already.' using errcode = '22023'; end if;
  if p ->> 'do' = 'record' then
    select x.* into o from app._bank_owed() x where x.item = p ->> 'item' limit 1;
    if o.item is null then raise exception 'Choose an amount that is still owed.' using errcode = '22023'; end if;
    if r.amount_cents > o.owed_cents + 100 then raise exception 'It is more than what is owed. Record it on its own page, then close this one with a note.' using errcode = '22023'; end if;
    v_pay := app._bank_write(r, o.item, 'by a person', v_note, p_staff);
  elsif p ->> 'do' = 'ignore' then
    if coalesce(length(v_note), 0) < 3 then raise exception 'Write why it is closed.' using errcode = '22023'; end if;
    update app.bank_receipt set status = 'ignored', how = 'by a person', note = v_note, settled_by = p_staff, settled_at = now() where id = r.id;
  else raise exception 'Choose what to do.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.' || (p ->> 'do'), r.id::text, jsonb_build_object('item', p ->> 'item', 'payment', v_pay, 'amount_cents', r.amount_cents));
  perform app._bank_todo_close(r.id::text);
  perform app._bank_unproven_close();
  return jsonb_build_object('ok', true);
end $$;

create function app.bank_receipt_switch(p_on boolean, p_staff uuid) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff where id = p_staff and active and owner) then raise exception 'Only an owner changes this.' using errcode = '42501'; end if;
  update app.bank_receipt_setting set by_itself = coalesce(p_on, false), changed_by = p_staff, changed_at = now();
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'bank_receipt.switch', 'by_itself', jsonb_build_object('on', coalesce(p_on, false)));
end $$;

create function app.bank_receipt_list(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not app._bank_may(p_staff) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  return jsonb_build_object('by_itself', (select by_itself from app.bank_receipt_setting), 'owner', (select owner from app.staff where id = p_staff),
    'waiting', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'memo', r.memo, 'bank_reference', r.bank_reference, 'at', r.sent_at,
        'verified', r.verified, 'deposited', r.deposited, 'why', coalesce(nullif(concat_ws(' ', j ->> 'why', app._bank_missing(r), r.ai_said), ''), r.note), 'item', j ->> 'item', 'number', j ->> 'number', 'url', j ->> 'url') order by r.verified desc, r.received_at desc), '[]')
      from (select * from app.bank_receipt where status = 'new' order by verified desc, received_at desc limit 100) r cross join lateral app._bank_judge(r::app.bank_receipt) j),
    'open', (select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'number', x.number, 'name', x.names[1], 'owed_cents', x.owed_cents) order by x.number), '[]') from (select * from app._bank_owed() limit 500) x),
    'settled', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'amount_cents', r.amount_cents, 'sender', r.sender_name, 'item', r.item, 'status', r.status, 'how', r.how, 'note', r.note, 'extra_cents', r.extra_cents, 'at', r.settled_at) order by r.settled_at desc), '[]')
      from (select * from app.bank_receipt where status <> 'new' order by settled_at desc limit 50) r));
end $$;


-- ---- this site's own tables
-- What is written in a message: job, quote and invoice numbers. A booked quote and an invoice stand for their job, so two numbers of one
-- job are one. Partner sites write their numbers without CG.
create or replace function app._bank_numbers(p_text text) returns text[]
language sql stable set search_path = pg_catalog, pg_temp as $$
  with n as (select distinct regexp_replace(m[1], '[^A-Z0-9]', '', 'g') as k from regexp_matches(upper(left(coalesce(p_text, ''), 4000)), '(?:^|[^A-Z0-9])(CG[ -]?[JQI][ -]?[0-9]{3,}|[JQI]-[0-9]{3,})(?![A-Z0-9])', 'g') m)
  select coalesce(array_agg(distinct replace(coalesce(
      (select j.job_number from public.cleanguys_jobs j where replace(j.job_number, '-', '') in (n.k, 'CG' || n.k) limit 1),
      (select coalesce(j.job_number, q.number) from public.cleanguys_quotes q left join public.cleanguys_jobs j on j.id = q.job_id where replace(q.number, '-', '') in (n.k, 'CG' || n.k) limit 1),
      (select j.job_number from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id where replace(i.number, '-', '') in (n.k, 'CG' || n.k) limit 1), n.k), '-', '')), '{}') from n $$;

alter table app.payment add column bank_reference text;
create unique index payment_bank_reference on app.payment (bank_reference) where bank_reference is not null and status = 'succeeded';
-- a payment from a proven bank email may have no person behind it; its bank reference says where it came from
alter table app.payment drop constraint payment_manual_by;
alter table app.payment add constraint payment_manual_by check (kind <> 'manual' or method = 'gift_card' or method <> 'card' and (recorded_by is not null or bank_reference is not null));

-- every correction of a payment that was typed in or came from a bank email. Nothing is deleted: the old payment stays, marked taken back.
create table app.payment_fix (
  id               uuid primary key default gen_random_uuid(),
  at               timestamptz not null default now(),
  staff_id         uuid not null references app.staff(id),
  payment_id       uuid not null unique references app.payment(id),
  new_payment_id   uuid references app.payment(id),
  kind             text not null check (kind in ('take_back', 'gave_back', 'amount', 'move')),
  from_ref         text not null,
  to_ref           text,
  job_id           uuid references public.cleanguys_jobs(id),
  to_job_id        uuid references public.cleanguys_jobs(id),
  quote_id         uuid references public.cleanguys_quotes(id),
  amount_cents     bigint not null,
  new_amount_cents bigint,
  was_paid         boolean not null default false, -- the job was paid in full before this: the crew's earnings keep counting it
  reason           text not null check (length(reason) between 5 and 300)
);
create index payment_fix_job on app.payment_fix (job_id);
create index payment_fix_to_job on app.payment_fix (to_job_id);
create index payment_fix_quote on app.payment_fix (quote_id);
create index payment_fix_new on app.payment_fix (new_payment_id);
create index payment_fix_staff on app.payment_fix (staff_id);
alter table app.payment_fix enable row level security;
revoke all on app.payment_fix from public, anon, authenticated;

-- what is paid on a deposit: by card, by gift card and by hand, on the quote or on its job
create function app.deposit_in(p_quote text) returns integer
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(sum(y.captured_cents - y.refunded_cents), 0)::integer from app.payment y where y.kind in ('manual', 'charge') and y.status = 'succeeded'
    and y.reference in (p_quote, (select j.job_number from public.cleanguys_quotes q join public.cleanguys_jobs j on j.id = q.job_id where q.number = p_quote)) $$;
-- the deposit of a booked job whose payment was taken back: it is owed again, and the client can pay it again
create function app.deposit_back(q public.cleanguys_quotes) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select q.job_id is not null and q.deposit_paid_at is null and q.deposit_cents > 0 and exists (select 1 from app.payment_fix f where f.quote_id = q.id) and app.payreq_payable(q.number) and app.payreq_due(q.number) > 0 $$;
-- the client said it is sent in the last three days: nobody is chased while Finance looks. After that the reminders go on.
create function app.etransfer_told_lately(p_refs text[]) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.todo where kind = 'etransfer_sent' and done_at is null and created_at > now() - interval '3 days' and source = any (select 'etransfer:' || r from unnest(p_refs) r)) $$;
-- a signed quote whose deposit is paid in part, or whose client says it is sent for as long as Finance looks for it: it does not run out
create function app.deposit_held(p_number text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.etransfer_told(array[p_number]) or exists (select 1 from public.cleanguys_quotes where number = p_number and signed_at is not null) and app.deposit_in(p_number) > app.gift_on(p_number) $$;
-- a quote the client can still act on: inside its days, or past them while its deposit is held. A card page that was open at the end does not open it again
create function app.quote_open(q public.cleanguys_quotes) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select q.status = 'sent' and (q.expires_at > now() or q.signed_at is not null and q.deposit_paid_at is null and q.deposit_cents > 0 and app.deposit_held(q.number)) $$;

create or replace function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text)
language sql stable set search_path = app, pg_temp as $$
  select 'invoice:' || i.id, j.job_number, array_remove(array[c.name, q.customer_name], null), app.invoice_left(i)::bigint, null::bigint[], '/staff/jobs/' || j.id
    from public.cleanguys_invoices i join public.cleanguys_jobs j on j.id = i.job_id left join public.cleanguys_customers c on c.id = j.customer_id left join public.cleanguys_quotes q on q.id = j.quote_id
   where i.status not in ('paid', 'void') and j.status <> 'cancelled' and app.invoice_left(i) > 0
  union all
  select 'job:' || x.id, x.job_number, x.names, x.cents::bigint, x.parts, '/staff/jobs/' || x.id
    from (select j.id, j.job_number, array_remove(array[c.name, q.customer_name], null) as names, app.job_to_invoice(j.id) as cents,
                 case when q.deposit_cents > 0 and q.deposit_paid_at is null and app.payreq_due(q.number) > 0 then array[app.payreq_due(q.number)::bigint] end as parts
            from public.cleanguys_jobs j left join public.cleanguys_customers c on c.id = j.customer_id left join public.cleanguys_quotes q on q.id = j.quote_id
           where j.status not in ('cancelled', 'requested', 'paid') and not exists (select 1 from public.cleanguys_invoices i where i.job_id = j.id and i.status not in ('paid', 'void'))) x where x.cents > 0
  union all
  select 'quote:' || q.id, q.number, array_remove(array[c.name, q.customer_name], null), app.payreq_due(q.number)::bigint, null, '/staff/payments'
    from public.cleanguys_quotes q left join public.cleanguys_customers c on c.id = q.customer_id
   where q.status = 'sent' and q.job_id is null and q.signed_at is not null and q.deposit_paid_at is null and q.deposit_cents > 0 and app.quote_open(q) and app.payreq_due(q.number) > 0 $$;

-- tips and gift cards have numbers of their own and never count here
create or replace function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text)
language sql stable set search_path = app, pg_temp as $$
  select coalesce('invoice:' || i.id, 'job:' || j.id, 'quote:' || q.id), coalesce(j.job_number, q.number), array_remove(array[c.name, q.customer_name], null), y.captured_cents, (y.created_at at time zone 'America/Toronto')::date,
         coalesce(y.bank_reference, (select w from regexp_split_to_table(upper(coalesce(y.note, '')), '[^A-Z0-9]+') w where length(w) between 8 and 40 and w ~ '[0-9]' and w ~ '[A-Z]' limit 1)), y.id::text
    from app.payment y left join public.cleanguys_invoices i on i.number = y.reference
    left join public.cleanguys_quotes q0 on q0.number = y.reference
    left join public.cleanguys_jobs j on j.id = coalesce(i.job_id, q0.job_id, (select k.id from public.cleanguys_jobs k where k.job_number = y.reference))
    left join public.cleanguys_quotes q on q.id = coalesce(j.quote_id, q0.id)
    left join public.cleanguys_customers c on c.id = coalesce(j.customer_id, q.customer_id)
   where y.kind = 'manual' and y.method in ('etransfer', 'bank', 'other') and y.status = 'succeeded' and (j.id is not null or q.id is not null) and y.created_at >= p_since::timestamp at time zone 'America/Toronto' $$;

-- The way a person records it: app.payment_manual, with the same receipt to the client. p_staff is null only when it is recorded by itself.
create or replace function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text
language plpgsql set search_path = app, pg_temp as $$
declare v_id uuid := split_part(p_item, ':', 2)::uuid; v jsonb;
begin
  perform set_config('app.bank_reference', coalesce(p_bank_reference, ''), true);
  v := app.payment_manual(jsonb_build_object('anyway', true, 'amount', to_char(p_amount_cents / 100.0, 'FM999999990.00'), 'method', 'etransfer', 'note', 'e-Transfer ' || coalesce(p_bank_reference, 'with no reference') || ', sent ' || p_day)
    || case when p_item like 'quote:%' then jsonb_build_object('quote_id', v_id) when p_item like 'job:%' then jsonb_build_object('job_id', v_id)
            else jsonb_build_object('invoice_id', v_id, 'job_id', (select i.job_id from public.cleanguys_invoices i where i.id = v_id)) end);
  perform set_config('app.bank_reference', '', true);
  return v ->> 'id';
end $$;

create or replace function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text)
language sql stable set search_path = app, pg_temp as $$
  with k as (select j.id as job_id, lower(coalesce(j.customer_email, q.customer_email)) as email, app.phone_e164(coalesce(c.phone, q.phone)) as phone
               from (select split_part(p_item, ':', 1) as kind, split_part(p_item, ':', 2)::uuid as id) x
               left join public.cleanguys_jobs j on j.id = case x.kind when 'job' then x.id when 'invoice' then (select i.job_id from public.cleanguys_invoices i where i.id = x.id) end
               left join public.cleanguys_quotes q on q.id = case x.kind when 'quote' then x.id else j.quote_id end
               left join public.cleanguys_customers c on c.id = coalesce(j.customer_id, q.customer_id))
  select m.created_at, m.sender_type in ('admin', 'fleet'), m.message from k join public.cleanguys_messages m on m.job_id = k.job_id where m.created_at between p_from and p_to
  union all
  select m.at, m.sender <> 'visitor', m.body from k join app.chat_conversation t on lower(t.email) = k.email join app.chat_message m on m.conversation_id = t.id where m.at between p_from and p_to
  union all
  select m.at, m.direction = 'out', m.body from k join app.phone_thread t on t.phone = k.phone join app.phone_message m on m.thread_id = t.id where m.at between p_from and p_to
  union all
  select i.received_at, false, concat_ws(': ', nullif(i.subject, ''), left(i.body, 1000)) from k join app.inbound_mail i on lower(i.from_address) = k.email and i.proven where i.received_at between p_from and p_to $$;

create or replace function app._bank_todo(p_ref text, p_title text, p_detail text) returns void
language sql set search_path = app, pg_temp as $$
  insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
  select left(p_title, 300), left(p_detail, 1500), 1, 'bank_receipt:' || p_ref, 'bank_receipt', 'finance', now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, '/staff/payments'
   where not exists (select 1 from app.todo where source = 'bank_receipt:' || p_ref and done_at is null) $$;
create or replace function app._bank_todo_close(p_ref text) returns void
language sql set search_path = app, pg_temp as $$ update app.todo set done_at = now(), closed_by = 'rule' where source = 'bank_receipt:' || p_ref and done_at is null $$;


create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---- a deposit: payments by hand on it count, a deposit paid in two parts is not asked for twice
select pg_temp.patch_fn('app.payreq_due(text)'::regprocedure, $old$q.deposit_cents - app.gift_on(q.number)$old$, $new$q.deposit_cents - app.deposit_in(q.number)$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$  if q.status <> 'sent' or q.expires_at <= now() then$old$, $new$  if not app.deposit_back(q) and not app.quote_open(q) then$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$  if q.chosen_date < (now()$old$, $new$  if q.job_id is null and q.chosen_date < (now()$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$  if app.gift_on(q.number) >= q.deposit_cents then raise exception 'Your gift card covers the deposit. Call or email us and we book your day.' using$old$, $new$  if app.deposit_in(q.number) >= q.deposit_cents then raise exception '% covers the deposit. Call or email us and we book your day.', case when app.gift_on(q.number) >= q.deposit_cents then 'Your gift card' else 'What you paid' end using$new$);
select pg_temp.patch_fn('app.deposit_begin(jsonb)'::regprocedure, $old$q.deposit_cents - app.gift_on(q.number)$old$, $new$app.payreq_due(q.number)$new$);
select pg_temp.patch_fn('app.quote_view(jsonb)'::regprocedure, $old$    'gift_cents', app.gift_on(q.number),$old$, $new$    'deposit_back', app.deposit_back(q), 'deposit_left_cents', case when q.deposit_paid_at is null and q.deposit_cents > 0 then app.payreq_due(q.number) else 0 end,
    'gift_cents', app.gift_on(q.number),$new$);
select pg_temp.patch_fn('app.quote_view(jsonb)'::regprocedure, $old$    'open', q.status = 'sent' and q.expires_at > now(),$old$, $new$    'open', app.quote_open(q), 'expires_at', case when q.expires_at > now() or q.status <> 'sent' then q.expires_at end,$new$);
select pg_temp.patch_fn('app.client_account(jsonb)'::regprocedure, $old$'expires_at', q.expires_at, 'created_at', q.created_at, 'open', q.status = 'sent' and q.expires_at > now())$old$, $new$'expires_at', case when q.expires_at > now() or q.status <> 'sent' then q.expires_at end, 'created_at', q.created_at, 'open', app.quote_open(q))$new$);
select pg_temp.patch_fn('app.quote_day(jsonb)'::regprocedure, $old$q.status <> 'sent' or q.signed_at is null or q.expires_at <= now() then$old$, $new$q.signed_at is null or not app.quote_open(q) then$new$);
-- a gift card after a part payment: never more than is left, and the quote is booked when the two cover the deposit
select pg_temp.patch_fn('app.gift_use(jsonb)'::regprocedure, $old$if q.status = 'sent' and q.expires_at <= now() or$old$, $new$if q.status = 'sent' and not app.quote_open(q) or$new$);
select pg_temp.patch_fn('app.gift_use(jsonb)'::regprocedure, $old$v_due := q.total_cents - app.gift_on(q.number);$old$, $new$v_due := q.total_cents - app.deposit_in(q.number);$new$);
select pg_temp.patch_fn('app.quote_signed()'::regprocedure, $old$app.gift_on(q.number) >= q.deposit_cents$old$, $new$app.deposit_in(q.number) >= q.deposit_cents$new$);
select pg_temp.patch_fn('app.client_owed(text, uuid)'::regprocedure, $old$        case when q.chosen_date < $old$, $new$        case when q.job_id is null and q.chosen_date < $new$);
select pg_temp.patch_fn('app.client_owed(text, uuid)'::regprocedure, $old$        greatest(q.deposit_cents - app.gift_on(q.number), 0) as cents, (q.expires_at at time zone 'America/Toronto')::date as due_on,$old$, $new$        app.payreq_due(q.number) as cents, case when q.job_id is null and q.expires_at > now() then (q.expires_at at time zone 'America/Toronto')::date end as due_on,$new$);
select pg_temp.patch_fn('app.client_owed(text, uuid)'::regprocedure, $old$ and p_job is null and q.status = 'sent' and q.signed_at is not null and q.deposit_paid_at is null and q.expires_at > now()$old$, $new$
       and (p_job is null and q.status = 'sent' and q.signed_at is not null and q.deposit_paid_at is null and app.quote_open(q) or (p_job is null or q.job_id = p_job) and app.deposit_back(q))$new$);
select pg_temp.patch_fn('app.deposit_started(text)'::regprocedure, $old$and expires_at > now())$old$, $new$and expires_at > now())
    or app.deposit_held(p_number)$new$);
select pg_temp.patch_fn('app.job_balance_chase()'::regprocedure, $old$or app.payreq_due(i.number) = 0;$old$, $new$or app.payreq_due(i.number) = 0 or app.etransfer_told_lately(array[i.number]);$new$);

-- ---- recording by hand
-- app.bank_reference is set only by app._bank_record: nobody can send it
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$v_id uuid;
begin$old$, $new$v_id uuid; v_bank text := nullif(current_setting('app.bank_reference', true), '');
begin$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$  if v_role is null then$old$, $new$  if p_staff is null and v_bank is not null then v_owner := true; elsif v_role is null then$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$captured_cents, note, recorded_by)$old$, $new$captured_cents, note, recorded_by, bank_reference)$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$left(p ->> 'note', 500), p_staff)$old$, $new$left(p ->> 'note', 500), p_staff, v_bank)$new$);
select pg_temp.patch_fn('app.manual_payment_record(uuid, jsonb)'::regprocedure, $old$values (p_staff::text, 'payment.manual'$old$, $new$values (coalesce(p_staff::text, 'system'), 'payment.manual'$new$);

-- The same money is not written down twice, and not more than is open, unless the person says so.
create function app.payment_hand_check(p jsonb, p_item text, p_number text, p_refs text[], p_open integer) returns void
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_amount bigint := app.cents(p ->> 'amount');
begin
  if coalesce(p ->> 'anyway', '') in ('true', 'on') then return; end if;
  if p ->> 'method' in ('etransfer', 'bank', 'other') then
    if exists (select 1 from app.bank_receipt b join app.payment z on z.id::text = b.payment_ref where b.status = 'recorded' and z.reference = any (p_refs) and z.status = 'succeeded' and v_amount in (b.amount_cents, z.amount_cents)) then
      raise exception 'An e-Transfer of % is on % already, from its bank email. If this is another one, tick "Record it anyway".', app.money(v_amount), p_number using errcode = 'P0001'; end if;
    if exists (select 1 from app.bank_receipt b cross join lateral app._bank_candidates(b) k where b.status = 'new' and b.verified and b.amount_cents = v_amount and k.item = p_item) then
      raise exception 'A bank email about % that may be this money waits on Payments. Record it there. If this is another one, tick "Record it anyway".', app.money(v_amount) using errcode = 'P0001'; end if;
  end if;
  if v_amount > p_open then raise exception 'Only % is open on %. If the client paid more, tick "Record it anyway".', app.money(p_open), p_number using errcode = 'P0001'; end if;
end $$;

-- money of a deposit that waits for a person: the rest did not come, or the quote ended with part of it paid
create function app.deposit_todos_done(p_quote uuid) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.todo set done_at = now(), closed_by = 'rule' where done_at is null and kind in ('deposit_part', 'deposit_give_back') and (source = 'deposit_give_back:' || p_quote or source like 'deposit_part:' || p_quote || ':%') $$;
create function app.deposit_quote_over() returns trigger
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_cents integer := app.deposit_in(new.number) - app.gift_on(new.number);
begin
  perform app.deposit_todos_done(new.id);
  if new.job_id is null and new.status in ('expired', 'declined', 'withdrawn') and v_cents > 0 then
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
    values ('Give back or move ' || app.money(v_cents) || ': quote ' || new.number || case new.status when 'withdrawn' then ' was taken back' when 'declined' then ' was declined' else ' ran out' end,
      coalesce(new.customer_name, 'The client') || ' paid this on the deposit. Send it back or move it to another job, then say so on Payments, under Paid on a quote with no job.', 1, 'deposit_give_back:' || new.id, 'deposit_give_back', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/payments');
  end if;
  return new;
end $$;
create trigger quote_deposit_over after update of status on public.cleanguys_quotes for each row when (new.status is distinct from old.status) execute function app.deposit_quote_over();
-- the first reminder asks for what is left: a gift card may have paid a part
select pg_temp.patch_fn('app.job_quote_followups()'::regprocedure, $old$'deposit', app.money(q.deposit_cents),$old$, $new$'deposit', app.money(app.payreq_due(q.number)), 'paid', case when app.deposit_in(q.number) > 0 then app.money(app.deposit_in(q.number)) end,$new$);
select pg_temp.patch_fn('app.job_quote_followups()'::regprocedure, $old$expires_at > now() and not app.deposit_started(number) loop$old$, $new$expires_at > now() and not app.deposit_started(number) and app.payreq_due(number) > 0 loop$new$);
-- part of a deposit is in: the client is asked for the rest after a day and after four, then Finance decides once
create function app.deposit_rest_chase() returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes; v_in integer; v_last timestamptz;
begin
  for q in select * from public.cleanguys_quotes where status = 'sent' and job_id is null and signed_at is not null and deposit_paid_at is null and deposit_cents > 0 and app.deposit_in(number) > app.gift_on(number) and not app.etransfer_told(array[number]) loop
    v_in := app.deposit_in(q.number);
    select max(y.updated_at) into v_last from app.payment y where y.reference = q.number and y.status = 'succeeded' and y.kind in ('manual', 'charge');
    if v_last <= now() - interval '7 days' then
      insert into app.todo (title, detail, priority, source, kind, role, due_at, due, url)
      select 'Quote ' || q.number || ': ' || app.money(app.payreq_due(q.number)) || ' of the deposit did not come', app.money(v_in) || ' is in from ' || coalesce(q.customer_name, 'the client') || ', and two reminders went out. Call the client, or give it back on Payments. The quote stays open until then.', 2,
             'deposit_part:' || q.id || ':' || v_in, 'deposit_part', 'finance', now() + interval '1 day', (now() at time zone 'America/Toronto')::date, '/staff/payments'
       where not exists (select 1 from app.todo where source = 'deposit_part:' || q.id || ':' || v_in);
    elsif app.setting_int('deposit_reminder_hours', 20) > 0 and app.hour_between(9, 19) and v_last <= now() - make_interval(hours => app.setting_int('deposit_reminder_hours', 20)) then
      perform app.notify('client_deposit_waiting', q.customer_email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'number', q.number, 'service', app.services_of(q.id, q.service_type),
        'deposit', app.money(app.payreq_due(q.number)), 'paid', app.money(v_in), 'quote_url', app.setting_text('site_origin') || '/q/' || q.view_token, 'valid_until', case when q.expires_at > now() then to_char(q.expires_at at time zone 'America/Toronto', 'FMMonth FMDD') end)),
        'client_deposit_waiting:' || q.id || ':part:' || v_in || case when v_last <= now() - interval '4 days' then ':2' else ':1' end);
    end if;
  end loop;
end $$;
select pg_temp.patch_fn('app.job_quote_followups()'::regprocedure, $old$  for q in select * from public.cleanguys_quotes where status = 'sent' and expires_at <= now()$old$, $new$  perform app.deposit_rest_chase();
  for q in select * from public.cleanguys_quotes where status = 'sent' and expires_at <= now()$new$);

-- the deposit is paid in full: say so on the quote, and book it when it was waiting for that
create function app.deposit_mark(p_quote uuid) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes;
begin
  select * into q from public.cleanguys_quotes where id = p_quote for update;
  if q.id is null or q.deposit_cents <= 0 or q.deposit_paid_at is not null or app.deposit_in(q.number) < q.deposit_cents then return; end if;
  update public.cleanguys_quotes set deposit_paid_at = now() where id = q.id;
  if q.job_id is null and q.signed_at is not null and q.status = 'sent' then perform app.quote_book(q.id); end if;
  perform app.deposit_todos_done(q.id);
end $$;
select pg_temp.patch_fn('app.gift_use(jsonb)'::regprocedure, $old$  elsif q.job_id is null and app.gift_on(q.number) >= q.deposit_cents then
    update public.cleanguys_quotes set deposit_paid_at = now() where id = q.id;
    perform app.quote_book(q.id);
  end if;$old$, $new$  else perform app.deposit_mark(q.id); end if;$new$);
-- money was written down on a job or a deposit: everything that follows from it
create function app.payment_landed(p_job uuid, p_quote uuid, p_ref text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_job is null then
    perform app.payreq_close(array[p_ref]);
    update app.todo set done_at = now(), closed_by = 'rule' where kind = 'etransfer_sent' and done_at is null and source = 'etransfer:' || p_ref;
    perform app.deposit_mark(p_quote);
    return;
  end if;
  if exists (select 1 from public.cleanguys_invoices where number = p_ref) then perform app.payreq_close(array[p_ref]); perform app.invoice_settle(p_ref); else perform app.gift_job_paid(p_job); end if;
  perform app.deposit_mark((select quote_id from public.cleanguys_jobs where id = p_job));
  -- "I sent it" of another open invoice stays: that money is not here yet
  update app.todo set done_at = now(), closed_by = 'rule' where kind = 'etransfer_sent' and done_at is null and source in (select 'etransfer:' || x from unnest(app.job_refs(p_job)) x
    where x = p_ref or not exists (select 1 from public.cleanguys_invoices o where o.number = x and o.status not in ('paid', 'void')));
  perform app.job_credit_sync(p_job);
end $$;

-- a deposit that came in by e-Transfer, cash or cheque on a quote that is signed and not booked yet
create function app.deposit_manual(p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare q public.cleanguys_quotes; v_id uuid; v_amount bigint := app.cents(p ->> 'amount'); v_job uuid;
begin
  select * into q from public.cleanguys_quotes where id = (p ->> 'quote_id')::uuid for update;
  if q.id is null then raise exception 'That quote was not found.' using errcode = 'P0001'; end if;
  if q.job_id is not null then return app.payment_manual(p - 'quote_id' || jsonb_build_object('job_id', q.job_id)); end if;
  if q.status <> 'sent' or q.signed_at is null or q.deposit_cents <= 0 or q.deposit_paid_at is not null then raise exception 'Quote % is not waiting for a deposit. Sales opens it again first.', q.number using errcode = 'P0001'; end if;
  if coalesce(v_amount, 0) = 0 then raise exception 'Enter the amount received, in dollars.' using errcode = 'P0001'; end if;
  perform app.payment_hand_check(p, 'quote:' || q.id, q.number, array[q.number], app.payreq_due(q.number));
  v_id := app.manual_payment_record(app.actor(), jsonb_build_object('reference', q.number, 'party_id', coalesce(q.customer_id, app.customer_for(q.customer_email, q.customer_name, q.phone)), 'amount_cents', v_amount, 'method', p ->> 'method',
    'note', nullif(btrim(left(coalesce(p ->> 'note', ''), 500)), '')));
  perform app.notify('client_payment_receipt', q.customer_email, jsonb_build_object('first_name', split_part(coalesce(q.customer_name, ''), ' ', 1), 'amount', app.money(v_amount), 'reference', q.number,
    'what', 'Deposit by ' || replace(p ->> 'method', 'etransfer', 'e-transfer')), 'client_payment_receipt:' || v_id);
  perform app.payment_landed(null, q.id, q.number);
  select job_id into v_job from public.cleanguys_quotes where id = q.id;
  insert into app.activity (kind, summary, url) values ('payment', app.money(v_amount) || ' recorded ' || case when app.actor() is null then 'from its bank email' else 'by hand' end || ' on ' || q.number, coalesce('/staff/jobs/' || v_job, '/staff/payments'));
  perform app.live_bump(array['jobs', 'quotes', 'activity', 'todos']);
  return jsonb_build_object('id', v_id, 'reference', q.number, 'job_id', v_job);
end $$;
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$begin
  select * into j from$old$, $new$begin
  if coalesce(p ->> 'quote_id', '') <> '' then return app.deposit_manual(p); end if;
  select * into j from$new$);
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$  select * into i from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') order by created_at desc limit 1;$old$, $new$  -- the invoice that is named, or the newest open one
  select * into i from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') and (coalesce(p ->> 'invoice_id', '') = '' or id::text = p ->> 'invoice_id') order by created_at desc limit 1;
  if i.id is null and coalesce(p ->> 'invoice_id', '') <> '' then raise exception 'That invoice has nothing open. Load the page again.' using errcode = 'P0001'; end if;$new$);
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$  v_id := app.manual_payment_record($old$, $new$  -- a job with no price yet takes any amount
  perform app.payment_hand_check(p, coalesce('invoice:' || i.id, 'job:' || j.id), j.job_number, app.job_refs(j.id), case when i.id is not null then app.invoice_left(i) when (app.job_money(j.id) ->> 'total_cents')::integer = 0 then 2147483647 else app.job_to_invoice(j.id) end);
  v_id := app.manual_payment_record($new$);
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$  if i.id is not null then perform app.payreq_close(array[i.number]); perform app.invoice_settle(i.number); else perform app.gift_job_paid(j.id); end if;
  perform app.etransfer_arrived(j.id);
  perform app.job_credit_sync(j.id);
$old$, $new$  perform app.payment_landed(j.id, null, v_ref);
$new$);
select pg_temp.patch_fn('app.payment_manual(jsonb)'::regprocedure, $old$' recorded by hand on '$old$, $new$case when app.actor() is null then ' recorded from its bank email on ' else ' recorded by hand on ' end$new$);

drop function app.etransfer_arrived(uuid); -- app.payment_landed does it, invoice by invoice

-- ---- the client says it is sent, Finance says it did not work
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $old$When it is there, record it on the job. For a deposit, book the quote first.'$old$, $new$When it is there, record it on Payments or on the job. When it did not work, say so there and the client is told.'$new$);
select pg_temp.patch_fn('app.etransfer_sent(jsonb)'::regprocedure, $old$'/staff/quotes/' || v_quote)$old$, $new$'/staff/payments')$new$);
-- p: ref (an invoice or quote number) or job_id, reason. The client reads the reason.
create function app.etransfer_declined(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g')); v_ref text := upper(btrim(coalesce(p ->> 'ref', ''))); i public.cleanguys_invoices; q public.cleanguys_quotes; j public.cleanguys_jobs; v_due integer; v_item text;
begin
  if not app._bank_may(app.actor()) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if length(v_reason) < 5 then raise exception 'Say what went wrong. The client reads it.' using errcode = 'P0001'; end if;
  if length(v_reason) > 300 then raise exception 'Keep what went wrong under 300 letters.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt'));
  if v_ref = '' then
    select * into j from public.cleanguys_jobs where id = nullif(p ->> 'job_id', '')::uuid;
    -- the one the client said is sent; with two open and nothing said, a person names it
    if (select count(*) > 1 and count(*) filter (where app.etransfer_told(array[x.number])) <> 1 from public.cleanguys_invoices x where x.job_id = j.id and x.status not in ('paid', 'void')) then
      raise exception 'Job % has more than one open invoice. Choose the one the e-Transfer was for.', j.job_number using errcode = 'P0001'; end if;
    select * into i from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') order by app.etransfer_told(array[number]) desc, created_at desc limit 1;
    if i.id is null then select * into q from public.cleanguys_quotes x where x.id = j.quote_id and app.payreq_payable(x.number) and app.payreq_due(x.number) > 0; end if;
  else
    select * into i from public.cleanguys_invoices where number = v_ref;
    if i.id is null then select * into q from public.cleanguys_quotes where number = v_ref; end if;
    select * into j from public.cleanguys_jobs where id = coalesce(i.job_id, q.job_id);
  end if;
  v_ref := coalesce(i.number, q.number);
  if v_ref is null then raise exception 'Nothing is open to pay here, so there is no e-Transfer to send again.' using errcode = 'P0001'; end if;
  v_due := app.payreq_due(v_ref);
  if coalesce(v_due, 0) = 0 or not app.payreq_payable(v_ref) then raise exception 'Nothing is open to pay on %, so there is no e-Transfer to send again.', v_ref using errcode = 'P0001'; end if;
  if q.id is not null and q.job_id is null and (q.signed_at is null or not app.quote_open(q)) then raise exception 'Quote % is not open any more. Sales sends a fresh one.', q.number using errcode = 'P0001'; end if;
  -- the money may be here: a client told to send it again would pay twice. The number, the client's name, or the amount when no number is named
  v_item := case when i.id is not null then 'invoice:' || i.id when q.job_id is not null then 'job:' || q.job_id else 'quote:' || q.id end;
  if exists (select 1 from app.bank_receipt b cross join lateral app._bank_candidates(b) k where b.status = 'new' and k.item = v_item and (k.by_number or k.name_full or k.fits and cardinality(app._bank_numbers(b.memo)) = 0)) then
    raise exception 'An e-Transfer that may be for % waits on Payments. Settle that one first, so the client does not pay twice.', coalesce(j.job_number, v_ref) using errcode = 'P0001'; end if;
  if not app.rate_check('etransfer_no:' || v_ref, 1, '10 minutes') then raise exception 'The client was just told. Wait ten minutes before you tell them again.' using errcode = 'P0001'; end if;
  update app.todo set done_at = now(), closed_by = app.actor()::text where kind = 'etransfer_sent' and done_at is null and source = 'etransfer:' || v_ref;
  -- time to send it again: the page in the email stays open
  if q.id is not null and q.job_id is null then update public.cleanguys_quotes set expires_at = greatest(expires_at, now() + interval '5 days') where id = q.id; end if;
  perform app.notify('client_etransfer_declined', coalesce(i.customer_email, q.customer_email), jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select c.name from public.cleanguys_customers c where c.id = j.customer_id), q.customer_name, ''), ' ', 1),
    'number', v_ref, 'job_number', j.job_number, 'reason', v_reason, 'amount', app.money(v_due), 'pay_url', app.setting_text('site_origin') || case when i.id is not null then '/invoice/' || i.view_token else '/q/' || q.view_token end)),
    'client_etransfer_declined:' || v_ref || ':' || extract(epoch from now())::bigint);
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'etransfer.declined', v_ref, jsonb_build_object('reason', v_reason, 'left_cents', v_due));
  insert into app.activity (kind, summary, url) values ('payment', 'The e-Transfer for ' || v_ref || ' did not work: the client was told', coalesce('/staff/jobs/' || j.id, '/staff/payments'));
  perform app.live_bump(array['jobs', 'todos', 'activity']);
  return jsonb_build_object('ok', true, 'left_cents', v_due);
end $$;

-- ---- a payment put right
-- a paid invoice opens again only when its payment was put right
select pg_temp.patch_fn('app.invoice_paid_stays()'::regprocedure, $old$new.status is distinct from 'paid' then$old$, $new$new.status is distinct from 'paid' and coalesce(current_setting('app.invoice_reopen', true), '') <> old.id::text then$new$);
-- the crew's earnings by month do not move because of a client's corrected payment
select pg_temp.patch_fn('app.invoice_settle(text)'::regprocedure, $old$set status = 'paid', updated_at = now() where id = i.job_id$old$, $new$set status = 'paid', updated_at = case when exists (select 1 from app.payment_fix f where f.job_id = i.job_id and f.was_paid) then updated_at else now() end where id = i.job_id$new$);
select pg_temp.patch_fn('app.gift_job_paid(uuid)'::regprocedure, $old$set status = 'paid', updated_at = now() where id = p_job$old$, $new$set status = 'paid', updated_at = case when exists (select 1 from app.payment_fix f where f.job_id = p_job and f.was_paid) then updated_at else now() end where id = p_job$new$);
select pg_temp.patch_fn('app.fleet_app(jsonb)'::regprocedure, $old$x.status = 'paid' and (x.updated_at$old$, $new$(x.status = 'paid' or x.status in ('completed', 'invoiced') and exists (select 1 from app.payment_fix pf where pf.job_id = x.id and pf.was_paid)) and (x.updated_at$new$);

-- a commission is for money that came in: what was taken back counts as missing until the job is paid again
select pg_temp.patch_fn('app.referral_sync(uuid)'::regprocedure, $old$  if e.id is null then
    if j.status$old$, $new$  v_gross := v_gross + greatest(least((app.job_money(j.id) ->> 'balance_cents')::bigint,
    (select coalesce(sum(greatest(f.amount_cents - case f.kind when 'amount' then f.new_amount_cents else 0 end, 0)), 0) from app.payment_fix f where f.job_id = j.id)), 0);
  if e.id is null then
    if j.status$new$);
-- the books: a payment written on a job number belongs to that job, not to Unallocated
select pg_temp.patch_fn('app.ledger_parts_of(app.payment, bigint)'::regprocedure, $old$where ii.number = x.reference));$old$, $new$where ii.number = x.reference), (select jb.id from public.cleanguys_jobs jb where jb.job_number = x.reference));$new$);

-- After a payment of a job was taken back or changed: the job owes what it owes now, everywhere. Its invoice opens again (or carries the
-- difference, or a new one is made), with a new due date, and the reminders count from today.
create function app.payment_resettle(p_job uuid, p_ref text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare j public.cleanguys_jobs; i public.cleanguys_invoices; v_bal integer; v_left integer; v_paid integer; v_gap integer; v_due date := (now() at time zone 'America/Toronto')::date + app.setting_int('invoice_due_days', 14); v_again boolean := false;
begin
  select * into j from public.cleanguys_jobs where id = p_job for update;
  v_bal := (app.job_money(j.id) ->> 'balance_cents')::integer;
  select * into i from public.cleanguys_invoices where number = p_ref and status <> 'void' for update;
  if i.id is not null then
    i.status := 'sent'; v_left := app.invoice_left(i);
    if v_left > 0 and v_bal > 0 then
      perform set_config('app.invoice_reopen', i.id::text, true);
      update public.cleanguys_invoices set status = 'sent', paid_at = null where id = i.id;
      perform set_config('app.invoice_reopen', '', true);
      v_again := true;
    else perform app.invoice_settle(i.number); end if;
  else
    select * into i from public.cleanguys_invoices where job_id = j.id and status not in ('paid', 'void') order by created_at desc limit 1 for update;
    if i.id is not null then
      v_gap := v_bal - (select coalesce(sum(app.invoice_left(x)), 0)::integer from public.cleanguys_invoices x where x.job_id = j.id and x.status not in ('paid', 'void'));
      v_paid := round(i.amount_cad * 100)::integer - app.invoice_left(i);
      if v_gap <> 0 then
        if greatest(round(i.amount_cad * 100)::integer + v_gap, v_paid) = 0 then update public.cleanguys_invoices set status = 'void', amount_cad = 0 where id = i.id;
        else update public.cleanguys_invoices set amount_cad = greatest(round(i.amount_cad * 100)::integer + v_gap, v_paid) / 100.0 where id = i.id; perform app.invoice_settle(i.number); end if;
      end if;
      v_again := v_gap > 0;
    elsif v_bal > 0 and (j.status in ('invoiced', 'paid') or exists (select 1 from public.cleanguys_invoices where job_id = j.id and status = 'paid')) then
      perform app.quiet(true); -- the one email about the correction carries the link
      perform app.invoice_make(jsonb_build_object('job_id', j.id));
      perform app.quiet(false);
    end if;
  end if;
  if v_again then
    update public.cleanguys_invoices set due_date = greatest(due_date, v_due), reminder_count = 0, last_reminded_at = null, status = 'sent' where id = i.id and status <> 'void';
    update app.notification_outbox set dedupe_key = null, status = case status when 'queued' then 'suppressed' else status end where dedupe_key = 'client_invoice_paid:' || i.id or dedupe_key like 'client_balance:' || i.id || ':%';
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = j.id and kind = 'balance_chase' and done_at is null;
  end if;
  update public.cleanguys_jobs set status = 'invoiced' where id = j.id and status = 'paid' and v_bal > 0;
  update public.cleanguys_quotes q set deposit_paid_at = null where q.job_id = j.id and q.deposit_paid_at is not null and q.deposit_cents > 0 and (app.job_money(j.id) ->> 'paid_cents')::integer < q.deposit_cents
     and not exists (select 1 from public.cleanguys_invoices x where x.job_id = j.id and x.status <> 'void');
  perform app.payreq_close(app.job_refs(j.id));
  perform app.gift_job_paid(j.id);
  perform app.deposit_mark(j.quote_id);
  perform app.job_credit_sync(j.id);
end $$;

-- p: payment_id, reason, and one of: nothing (take it back), amount (it was typed wrong), to (a job, invoice or quote number it belongs to).
-- No money moves and nothing goes back to anybody: only what the books and the jobs say.
create function app.payment_fix(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare y app.payment; n app.payment; j public.cleanguys_jobs; q public.cleanguys_quotes; tj public.cleanguys_jobs; tq public.cleanguys_quotes; ti public.cleanguys_invoices; r app.bank_receipt; l app.journal; f app.payment_fix; s app.staff;
  v_reason text := btrim(regexp_replace(coalesce(p ->> 'reason', ''), '\s+', ' ', 'g')); v_to text := upper(regexp_replace(coalesce(p ->> 'to', ''), '\s', '', 'g')); v_new bigint := case when coalesce(btrim(p ->> 'amount'), '') <> '' then app.cents(p ->> 'amount') end;
  v_any boolean := coalesce(p ->> 'anyway', '') in ('true', 'on'); v_kind text; v_open integer; v_limit bigint; v_left integer; v_url text; v_email text; v_bank text; v_what text; k record;
begin
  if not app._bank_may(app.actor()) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if length(v_reason) < 5 then raise exception 'Say why it is put right.' using errcode = 'P0001'; end if;
  if length(v_reason) > 300 then raise exception 'Keep the reason under 300 letters.' using errcode = 'P0001'; end if;
  -- a form says what to do; an empty field never turns into taking the payment back
  if p ? 'do' then
    if p ->> 'do' = 'move' and v_to = '' then raise exception 'Write the job, invoice or quote number it belongs to.' using errcode = 'P0001'; end if;
    if p ->> 'do' = 'amount' and coalesce(btrim(p ->> 'amount'), '') = '' then raise exception 'Enter the right amount, in dollars.' using errcode = 'P0001'; end if;
    if coalesce(p ->> 'do', '') not in ('take_back', 'gave_back', 'amount', 'move') then raise exception 'Choose what to do.' using errcode = 'P0001'; end if;
    if p ->> 'do' <> 'move' then v_to := ''; end if;
    if p ->> 'do' <> 'amount' then p := p - 'amount'; v_new := null; end if;
  end if;
  if v_to <> '' and coalesce(btrim(p ->> 'amount'), '') <> '' then raise exception 'Change the amount or move it, one at a time.' using errcode = 'P0001'; end if;
  if coalesce(btrim(p ->> 'amount'), '') <> '' and coalesce(v_new, 0) <= 0 then raise exception 'Enter the right amount, in dollars.' using errcode = 'P0001'; end if;
  v_kind := case when v_to <> '' then 'move' when v_new is not null then 'amount' when p ->> 'do' = 'gave_back' then 'gave_back' else 'take_back' end;
  perform pg_advisory_xact_lock(hashtext('app.bank_receipt')); -- before any job, like the matching of bank emails
  select * into y from app.payment where id = (p ->> 'payment_id')::uuid;
  if y.id is null then raise exception 'That payment was not found.' using errcode = 'P0001'; end if;
  select * into j from public.cleanguys_jobs where id = coalesce((select id from public.cleanguys_jobs where job_number = y.reference), (select job_id from public.cleanguys_invoices where number = y.reference), (select job_id from public.cleanguys_quotes where number = y.reference));
  if v_kind = 'move' then
    select * into tj from public.cleanguys_jobs where id = coalesce((select id from public.cleanguys_jobs where job_number = v_to), (select job_id from public.cleanguys_invoices where number = v_to), (select job_id from public.cleanguys_quotes where number = v_to));
    if tj.id is null then select * into tq from public.cleanguys_quotes where number = v_to for update; if tq.id is null then raise exception 'There is no job, invoice or quote %.', left(v_to, 40) using errcode = 'P0001'; end if; end if;
  end if;
  perform 1 from public.cleanguys_jobs where id in (j.id, tj.id) order by id for update;
  select * into j from public.cleanguys_jobs where id = j.id; select * into tj from public.cleanguys_jobs where id = tj.id;
  select * into q from public.cleanguys_quotes where id = coalesce(j.quote_id, (select id from public.cleanguys_quotes where number = y.reference)) for update;
  select * into y from app.payment where id = y.id for update;
  if y.kind <> 'manual' or y.method = 'gift_card' or j.id is null and q.id is null then raise exception 'Only a payment that was recorded by hand or from a bank email is put right here. A card payment is refunded.' using errcode = 'P0001'; end if;
  if y.status <> 'succeeded' then raise exception 'This payment was taken back already.' using errcode = 'P0001'; end if;
  if y.refunded_cents > 0 or app.payment_tip_cents(y.id) > 0 then raise exception 'Part of this money was given back or is a tip, so it stays as it is. Ask an Admin to put it right in Accounting.' using errcode = 'P0001'; end if;
  if v_kind = 'gave_back' and j.id is not null then raise exception 'This payment is on job %. Give money back from the job.', j.job_number using errcode = 'P0001'; end if;
  if j.status = 'cancelled' then raise exception 'Job % is cancelled. Ask an Admin to put it right in Accounting.', j.job_number using errcode = 'P0001'; end if;
  if app.being_paid(coalesce(app.job_refs(j.id), '{}') || coalesce(app.job_refs(tj.id), '{}') || array[y.reference]) then raise exception 'The client is paying right now. Try again in a minute.' using errcode = 'P0001'; end if;
  select * into s from app.staff where id = app.actor();
  select max_cents into v_limit from app.manual_payment_limit where role = s.role;
  if not s.owner and greatest(y.amount_cents, coalesce(v_new, 0)) > coalesce(v_limit, 0) then raise exception 'Your role can put right up to % at a time. Ask an Admin.', app.money(coalesce(v_limit, 0)) using errcode = '42501'; end if;
  select * into r from app.bank_receipt where payment_ref = y.id::text for update;

  if v_kind = 'amount' then
    if r.id is not null then raise exception 'This amount comes from the bank email, so it is right. Take the payment back or move it.' using errcode = 'P0001'; end if;
    if v_new = y.amount_cents then raise exception 'That is the amount already.' using errcode = 'P0001'; end if;
    v_open := case when j.id is null then app.payreq_due(q.number) else greatest((app.job_money(j.id) ->> 'balance_cents')::integer, 0) end;
    if not v_any and v_new - y.amount_cents > v_open and (j.id is null or (app.job_money(j.id) ->> 'total_cents')::integer > 0) then raise exception 'Only % more is open on %. If the client paid more, tick "Record it anyway".', app.money(v_open), coalesce(j.job_number, q.number) using errcode = 'P0001'; end if;
  elsif v_kind = 'move' then
    if tj.id = j.id or j.id is null and tq.id = q.id then raise exception 'It is on % already.', coalesce(j.job_number, q.number) using errcode = 'P0001'; end if;
    if tj.status = 'cancelled' then raise exception 'Job % is cancelled.', tj.job_number using errcode = 'P0001'; end if;
    if tj.id is not null then
      -- an invoice that is named is the one that gets it; a job with two open needs the invoice number
      select * into ti from public.cleanguys_invoices where number = v_to;
      if ti.status in ('paid', 'void') then raise exception 'Nothing is open to pay on %.', v_to using errcode = 'P0001'; end if;
      if ti.id is null and (select count(*) > 1 from public.cleanguys_invoices where job_id = tj.id and status not in ('paid', 'void')) then raise exception 'Job % has more than one open invoice. Write the invoice number.', tj.job_number using errcode = 'P0001'; end if;
      if ti.id is null then select * into ti from public.cleanguys_invoices where job_id = tj.id and status not in ('paid', 'void'); end if;
      v_open := case when ti.id is not null then app.invoice_left(ti) else app.job_to_invoice(tj.id) end; v_to := coalesce(ti.number, tj.job_number);
    else
      if tq.status <> 'sent' or tq.signed_at is null or tq.deposit_cents <= 0 or tq.deposit_paid_at is not null then raise exception 'Quote % is not waiting for a deposit.', tq.number using errcode = 'P0001'; end if;
      v_open := app.payreq_due(tq.number); v_to := tq.number;
    end if;
    if y.amount_cents > v_open then raise exception 'Only % is open on %.', app.money(v_open), coalesce(tj.job_number, tq.number) using errcode = 'P0001'; end if;
  end if;

  -- both change in one statement: what follows from a payment never sees the two together, and never neither of them
  v_bank := y.bank_reference;
  if v_kind in ('amount', 'move') then
    insert into app.payment (reference, party_id, kind, method, status, amount_cents, captured_cents, currency, note, recorded_by, created_at)
    values (case v_kind when 'move' then v_to else y.reference end, case when v_kind = 'move' then coalesce(tj.customer_id, tq.customer_id, app.customer_for(tq.customer_email, tq.customer_name, tq.phone)) else y.party_id end, 'manual', y.method, 'pending', coalesce(v_new, y.amount_cents), coalesce(v_new, y.amount_cents), y.currency,
      left(case v_kind when 'move' then 'Moved from ' || coalesce(j.job_number, q.number) else 'Put right, it said ' || app.money(y.amount_cents) end || ': ' || v_reason || coalesce('. ' || y.note, ''), 500), app.actor(), y.created_at) returning * into n;
  end if;
  insert into app.payment_fix (staff_id, payment_id, new_payment_id, kind, from_ref, to_ref, job_id, to_job_id, quote_id, amount_cents, new_amount_cents, was_paid, reason)
  values (app.actor(), y.id, n.id, v_kind, y.reference, case v_kind when 'move' then v_to end, j.id, tj.id, q.id, y.amount_cents, v_new, coalesce(j.status = 'paid', false), v_reason) returning * into f;
  update app.payment set updated_at = now(), status = case id when y.id then 'canceled' else 'succeeded' end, error = case id when y.id then left(case v_kind when 'move' then 'Moved to ' || v_to when 'amount' then 'Put right to ' || app.money(v_new) when 'gave_back' then 'Given back' else 'Taken back' end || ': ' || v_reason, 300) end where id in (y.id, n.id);
  if n.id is not null and v_bank is not null then update app.payment set bank_reference = v_bank where id = n.id; end if;
  update app.notification_outbox set status = 'suppressed' where dedupe_key = 'client_payment_receipt:' || y.id and status = 'queued';
  -- the books: what was posted is turned round today, in the open month. Somebody may have reversed it by hand already
  select * into l from app.journal where source_key = 'pay:' || y.id;
  if l.id is not null and not exists (select 1 from app.journal where source_key = 'reverse:' || l.id) then
    perform app.ledger_post('payback:' || y.id, 'reversal', (now() at time zone 'America/Toronto')::date, l.ref, left('Payment put right on ' || y.reference || ': ' || v_reason, 300),
      (select jsonb_agg(jsonb_build_object('a', x.account_code, 'party', x.party_id, 'cents', x.credit_cents - x.debit_cents)) from app.journal_line x where x.journal_id = l.id), app.actor());
  end if;
  -- the bank email goes with the money, and so does who is known to pay for whom. Taken back, it stays closed: a person records it where it belongs
  if r.id is not null and n.id is not null then
    update app.bank_receipt set payment_ref = n.id::text, item = coalesce('invoice:' || ti.id, 'job:' || tj.id, 'quote:' || tq.id), how = 'by a person', settled_by = app.actor(),
      payer_of = app._bank_name(coalesce((select c.name from public.cleanguys_customers c where c.id = tj.customer_id), tq.customer_name)) where id = r.id;
  elsif r.id is not null then
    update app.bank_receipt set status = 'ignored', payment_ref = null, payer_of = null, how = 'by a person', settled_by = app.actor(), settled_at = now(), note = left(case v_kind when 'gave_back' then 'Given back from ' else 'Taken back from ' end || coalesce(j.job_number, q.number) || ': ' || v_reason, 500) where id = r.id;
  end if;
  if j.id is not null then perform app.payment_resettle(j.id, y.reference); 
  else
    perform app.payreq_close(array[q.number]); perform app.deposit_mark(q.id);
    if app.deposit_in(q.number) <= app.gift_on(q.number) then perform app.deposit_todos_done(q.id); end if;
  end if;
  if v_kind = 'move' then
    perform app.payment_landed(tj.id, tq.id, v_to);
    perform app.notify('client_payment_receipt', coalesce(tj.customer_email, tq.customer_email), jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select c.name from public.cleanguys_customers c where c.id = tj.customer_id), tq.customer_name, ''), ' ', 1),
      'amount', app.money(n.amount_cents), 'reference', v_to, 'job_number', tj.job_number, 'what', 'Payment by ' || replace(n.method, 'etransfer', 'e-transfer'))), 'client_payment_receipt:' || n.id);
  end if;

  select * into q from public.cleanguys_quotes where id = q.id;
  v_email := coalesce(j.customer_email, q.customer_email);
  select i.number, app.invoice_left(i), '/invoice/' || i.view_token into v_what, v_left, v_url from public.cleanguys_invoices i where i.job_id = j.id and i.status not in ('paid', 'void') order by i.number = y.reference desc, i.created_at desc limit 1;
  -- a page to pay on only where it can really be paid
  if v_url is null and v_kind <> 'gave_back' and q.id is not null and (q.job_id is null and q.signed_at is not null and q.deposit_paid_at is null and app.quote_open(q) or app.deposit_back(q)) then v_what := q.number; v_left := app.payreq_due(q.number); v_url := '/q/' || q.view_token; end if;
  perform app.notify('client_payment_corrected', v_email, jsonb_strip_nulls(jsonb_build_object('first_name', split_part(coalesce((select c.name from public.cleanguys_customers c where c.id = j.customer_id), q.customer_name, ''), ' ', 1),
    'number', coalesce(j.job_number, q.number), 'job_number', j.job_number, 'kind', v_kind, 'amount', app.money(y.amount_cents), 'new_amount', app.money(v_new), 'left', case when v_left > 0 then app.money(v_left) end,
    'pay_url', case when v_left > 0 then app.setting_text('site_origin') || v_url end)), 'client_payment_corrected:' || y.id);
  insert into app.audit_log (actor, action, subject, detail) values (app.actor()::text, 'payment.' || v_kind, y.id::text, jsonb_strip_nulls(jsonb_build_object('reference', y.reference, 'to', f.to_ref, 'amount_cents', y.amount_cents, 'new_amount_cents', v_new, 'reason', v_reason)));
  insert into app.activity (kind, summary, url) values ('payment', case v_kind when 'move' then app.money(y.amount_cents) || ' moved from ' || y.reference || ' to ' || v_to when 'amount' then 'A payment on ' || y.reference || ' put right from ' || app.money(y.amount_cents) || ' to ' || app.money(v_new) else app.money(y.amount_cents) || case v_kind when 'gave_back' then ' given back on ' else ' taken back on ' end || y.reference end || ': ' || v_reason,
    coalesce('/staff/jobs/' || j.id, '/staff/payments'));
  -- the crew's pay stays as it is. Finance looks at it, before it goes out or after
  for k in select x.job_id, o.job_number, g.name, x.payout_cents, coalesce(w.status, '') in ('sent', 'sending') as gone,
                  case when w.status = 'sent' then 'It went out on ' || to_char(w.sent_at at time zone 'America/Toronto', 'FMMonth FMDD') || '.' when w.status = 'sending' then 'It is on its way to the bank now.'
                       when x.status = 'held' or w.status = 'held' then 'It is on hold.' when x.status = 'waiting' then 'It waits for approval, so it has not gone.'
                       when w.eligible_at > now() then 'It goes out on ' || to_char(w.eligible_at at time zone 'America/Toronto', 'FMMonth FMDD') || '.' else 'It goes out with the next payouts, today.' end as words
             from app.sub_payout x join public.cleanguys_jobs o on o.id = x.job_id join public.cleanguys_fleets g on g.id = x.fleet_id left join app.payout w on w.id = x.payout_id
            where x.job_id in (j.id, tj.id) and x.status <> 'cancelled' and coalesce(w.status, 'pending') not in ('canceled', 'reversed') loop
    insert into app.todo (title, detail, priority, source, kind, role, due_at, due, job_id, url)
    select 'Look at the crew''s pay for job ' || k.job_number || case when k.gone then ': it went out already' else ' before it goes out' end, k.name || case when k.gone then ' got ' else ' is due ' end || app.money(k.payout_cents) || '. ' || k.words || ' A client payment on this job was put right. The crew''s pay did not change.', 1, 'crew_pay_look:' || k.job_id, 'crew_pay_look', 'finance', now() + interval '4 hours', (now() at time zone 'America/Toronto')::date, k.job_id, '/staff/payouts'
     where not exists (select 1 from app.todo where source = 'crew_pay_look:' || k.job_id and done_at is null);
  end loop;
  perform app.live_bump(array['jobs', 'quotes', 'todos', 'activity', 'accounting']);
  return jsonb_build_object('ok', true, 'kind', v_kind, 'reference', coalesce(n.reference, y.reference), 'left_cents', coalesce(v_left, 0));
end $$;

-- ---- what the pages read
-- which payments can be put right, and what happened to each
select pg_temp.patch_fn('app.job_money(uuid)'::regprocedure, $old$'note', y.note, 'created_at', y.created_at)$old$, $new$'note', y.note, 'created_at', y.created_at,
        'from_bank', y.bank_reference is not null or exists (select 1 from app.bank_receipt b where b.payment_ref = y.id::text), 'can_fix', y.kind = 'manual' and y.method <> 'gift_card' and y.status = 'succeeded' and y.refunded_cents = 0)$new$);
-- the client reads neither our notes nor a payment that was never theirs
select pg_temp.patch_fn('app.job_money_client(uuid)'::regprocedure, $old$(m - 'refunds') || jsonb_build_object($old$, $new$(m - 'refunds') || jsonb_build_object('payments', (select coalesce(jsonb_agg(x - 'note' - 'from_bank' - 'can_fix' order by x ->> 'created_at' desc), '[]'::jsonb) from jsonb_array_elements(m -> 'payments') x where not (x ->> 'kind' = 'manual' and x ->> 'status' = 'canceled')), $new$);
-- the bank emails, and the payments clients still have to send: who says it is sent comes first
create function app.bank_receipts(p_staff uuid) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  return app.bank_receipt_list(p_staff) || jsonb_build_object('said', (select coalesce(jsonb_agg(jsonb_build_object('ref', x.ref, 'number', x.number, 'name', x.name, 'cents', x.cents, 'what', x.what, 'said_at', x.said_at, 'quote_id', x.quote_id, 'job_id', x.job_id, 'invoice_id', x.invoice_id) order by x.said_at nulls last, x.ref), '[]'::jsonb) from (
    select i.number as ref, j.job_number as number, c.name, app.invoice_left(i) as cents, 'Invoice' as what, t.created_at as said_at, null::uuid as quote_id, j.id as job_id, i.id as invoice_id
      from app.todo t join public.cleanguys_invoices i on t.source = 'etransfer:' || i.number join public.cleanguys_jobs j on j.id = i.job_id left join public.cleanguys_customers c on c.id = j.customer_id
     where t.kind = 'etransfer_sent' and t.done_at is null and i.status not in ('paid', 'void') and j.status <> 'cancelled'
    union all
    select q.number, coalesce(j.job_number, q.number), q.customer_name, app.payreq_due(q.number), 'Deposit', (select t.created_at from app.todo t where t.kind = 'etransfer_sent' and t.done_at is null and t.source = 'etransfer:' || q.number limit 1), case when q.job_id is null then q.id end, q.job_id, null
      from public.cleanguys_quotes q left join public.cleanguys_jobs j on j.id = q.job_id
     where q.deposit_cents > 0 and q.deposit_paid_at is null and q.signed_at is not null and (app.quote_open(q) or app.deposit_back(q)) and app.payreq_due(q.number) > 0) x),
    -- paid on a quote that has no job: put right, moved or given back here
    'loose', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'reference', y.reference, 'name', q.customer_name, 'amount_cents', y.amount_cents, 'created_at', y.created_at, 'from_bank', y.bank_reference is not null, 'status', q.status, 'can_fix', true) order by y.created_at desc), '[]'::jsonb)
      from app.payment y join public.cleanguys_quotes q on q.number = y.reference and q.job_id is null where y.kind = 'manual' and y.method <> 'gift_card' and y.status = 'succeeded' and y.refunded_cents = 0));
end $$;

-- ---- the emails
insert into app.notification_catalogue (code, audience, category, label, trigger) values
  ('client_etransfer_declined', 'client', 'transactional', 'Your e-Transfer did not work', 'Finance says an e-Transfer did not work'),
  ('client_payment_corrected', 'client', 'transactional', 'We put a payment right', 'Finance takes back, moves or changes a recorded payment');
-- locks-ok: one row by its key, and the rest of the file only makes functions
update app.settings set hint = 'Shown where a client pays, with the number to write in the message. Empty: e-Transfer is not offered.' where key = 'etransfer_email';

-- ---- the door and the server
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:payment_match' then$old$, $new$    when 'staff_read:bank_receipts' then perform app.require_role('finance'); return app.bank_receipts(p_staff);
    when 'staff_do:bank_receipt_settle' then perform app.require_role('finance'); return app.bank_receipt_settle(p, p_staff);
    when 'staff_do:bank_receipt_switch' then perform app.require_role('finance'); perform app.bank_receipt_switch((p ->> 'on')::boolean, p_staff); return jsonb_build_object('ok', true);
    when 'staff_do:payment_fix' then perform app.require_role('finance'); return app.payment_fix(p);
    when 'staff_do:etransfer_declined' then perform app.require_role('finance'); return app.etransfer_declined(p);
    when 'staff_do:payment_match' then$new$);
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'etransfer_sent' then$old$, $new$    when 'bank_receipt_take' then return to_jsonb(app.bank_receipt_take(p));
    when 'bank_receipt_ai_due' then return app.bank_receipt_ai_due();
    when 'bank_receipt_ai_said' then return to_jsonb(app.bank_receipt_ai_said(p));
    when 'job_bank_receipts' then return app.bank_receipt_tick();
    when 'etransfer_sent' then$new$);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_bank\_%' or p.proname like 'bank\_receipt%'
      or p.proname in ('deposit_in', 'deposit_back', 'quote_open', 'deposit_held', 'deposit_todos_done', 'deposit_quote_over', 'deposit_rest_chase', 'etransfer_told_lately', 'payment_hand_check', 'deposit_mark', 'payment_landed', 'deposit_manual', 'etransfer_declined', 'payment_resettle', 'payment_fix')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 223, applied_at = now();
