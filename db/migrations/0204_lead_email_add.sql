-- 0204 Staff add the email address of a lead who left none (REQ-136). Somebody who called leaves a phone number only: a quote goes by
-- email, and no page had a place to type the address they said. A missing address is added once; one that is there never changes.
-- The kit's sql/lead-email-add.sql.tmpl.
-- Test: db/tests/98_lead_email.sql, at its end.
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

create function app.lead_email_added(p_staff uuid, p_id text, p_email text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.lead set email = p_email, updated_at = now() where id = p_id::uuid;
  update app.quote_request set email = p_email where lead_id = p_id::uuid and email is null;
  insert into app.lead_note (lead_id, staff_id, body) values (p_id::uuid, p_staff, 'Added the email address ' || p_email);
  insert into app.activity (kind, summary, url, actor) values ('lead_email', 'Added an email address to a lead', '/staff/leads/' || p_id, p_staff::text);
  perform app.live_bump(array['leads', 'activity']);
end $$;

-- the kit's part
-- Staff add the email address of a lead who left none: somebody who called says it on the phone (REQ-136). Before, the lead page said
-- that a quote needs an address and had no place to type one. Only a missing address can be added; one that is there stays.
-- Apply after lead-email.sql.tmpl. No placeholder. The brand writes one function BEFORE this file, over its own tables:
--   app.lead_email_added(p_staff uuid, p_id text, p_email text) returns void
--                                  the address on the lead, a note with who added it, and what else shows the lead's address
-- app.lead_email_to (lead-email.sql.tmpl) says who may work this lead. Its door calls app.lead_email_add(staff, p) for the same roles.
create function app.lead_email_add(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_id text := left(btrim(coalesce(p ->> 'id', '')), 80);
  v_email text := lower(btrim(coalesce(p ->> 'email', '')));
  v_has text;
begin
  if p_staff is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  if length(v_email) > 254 or v_email !~ '^[^@\s<>,;"]+@[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$' or v_email ~ '\.\.' then
    raise exception 'That email address does not look right. Check it and type it again.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_email_add:' || v_id, 0));
  v_has := nullif(lower(btrim(app.lead_email_to(p_staff, v_id))), '');
  -- Save tapped twice is one change
  if v_has = v_email then return jsonb_build_object('ok', true, 'again', true); end if;
  if v_has is not null then raise exception 'This lead has an email address already. Load the page again.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_email, 'transactional') then raise exception 'Email to this address does not arrive. Check the spelling, or ask for another one.' using errcode = 'P0001'; end if;
  perform app.lead_email_added(p_staff, v_id, v_email);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function app.lead_email_add(uuid, jsonb), app.lead_email_added(uuid, text, text) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $old$    when 'staff_do:lead_email' then$old$, $new$    when 'staff_do:lead_email_add' then perform app.require_role('sales'); return app.lead_email_add(p_staff, p);
    when 'staff_do:lead_email' then$new$);
select pg_temp.patch_fn('app.lead_quote(jsonb)'::regprocedure, $old$Ask for it, then add them as a new lead with it.$old$, $new$Ask for it, save it under Contact, then build the quote.$new$);

update app.schema_marker set version = 204, applied_at = now();
