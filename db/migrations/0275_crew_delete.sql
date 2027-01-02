-- 0275 A crew company deletes its account from the app or the site (almash REQ-136, App Store rule 5.1.1(v)). The client
-- already could (client_delete). See docs/changes/2027-01-02-0275_crew_delete.md.
-- The company's row stays, with its details erased, because jobs, payouts and signed agreements point at it. Refused
-- while a job is booked or money is on its way to the company.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.sub_delete(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare f public.cleanguys_fleets := app.sub_of(p); v_email text; v_files jsonb; v_client boolean;
begin
  if lower(btrim(coalesce(p ->> 'confirm', ''))) <> 'delete' then raise exception 'Type DELETE to confirm.' using errcode = 'P0001'; end if;
  select * into f from public.cleanguys_fleets where id = f.id for update;
  v_email := lower(f.owner_email);
  -- open offers first: a yes given at the same moment waits on the row and then finds it withdrawn
  update app.job_offer set status = 'withdrawn', decided_at = now() where fleet_id = f.id and status = 'open';
  if exists (select 1 from public.cleanguys_jobs where (fleet_id = f.id or site_id = f.id) and status in ('quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress')) then
    raise exception 'A job is still booked or under way for your company. Finish it, or ask Dispatch to take it back, and then delete your account.' using errcode = 'P0001';
  end if;
  if exists (select 1 from app.sub_payout s left join app.payout o on o.id = s.payout_id
              where s.fleet_id = f.id and s.status <> 'cancelled' and (o.id is null or o.status not in ('sent', 'reversed', 'canceled')))
     or exists (select 1 from app.payout where party_id = f.id and status in ('pending', 'held', 'sending', 'failed')) then
    raise exception 'A payout to your company is still on its way. Delete your account once it is paid, or ask us about it.' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(k), '[]'::jsonb) into v_files from (
    select file_key as k from app.sub_document where fleet_id = f.id
    union all select f.logo_key where f.logo_key is not null
    union all select logo_key from app.sub_site where fleet_id = f.id and logo_key is not null) x;
  delete from app.sub_document where fleet_id = f.id;
  -- a paid payout points at its bank account, so the row stays and its contents go
  update app.payout_bank set account_holder = 'Deleted account', institution_no = '000', transit_no = '00000', account_no = 'deleted', account_last4 = '0000', beneficiary_id = null, is_current = false where party_id = f.id;
  update app.sub_site set status = 'paused', brand_name = 'Closed site', tagline = null, about = null, phone = null, email = null, logo_key = null, custom_domain = null where fleet_id = f.id;
  delete from app.sub_login where fleet_id = f.id;
  delete from app.sub_session where fleet_id = f.id;
  delete from app.push_device where fleet_id = f.id;
  delete from app.glance_phone where who = 'crew:' || f.id::text;
  delete from app.sub_notice where fleet_id = f.id;
  delete from app.notice_choice where who = 'crew:' || f.id::text;
  delete from app.notice_day_line where who = 'crew:' || f.id::text;
  -- its booking link, and with it any call it booked
  delete from app.meeting_link where fleet_id = f.id;
  -- a finder's record of the company keeps the fee and loses the contact
  update app.crew_lead set company = 'Deleted company', contact = 'Deleted', email = 'deleted-' || f.id::text || '@deleted.invalid', phone = null, city = null, note = null, updated_at = now() where fleet_id = f.id;
  delete from public.cleanguys_fleet_applications where lower(contact_email) = v_email;
  update app.todo set done_at = now() where fleet_id = f.id and done_at is null;
  update app.notification_outbox set status = 'suppressed' where to_address = v_email and status = 'queued';
  update public.cleanguys_fleets set name = 'Deleted company', owner_email = 'deleted-' || f.id::text || '@deleted.invalid', phone = null, contact_name = null, legal_name = null,
    business_number = null, address = null, city = null, postal = null, about = null, logo_url = null, logo_key = null, services = '{}', service_areas = '{}', referred_by = null,
    first_choice = false, status = 'declined', decline_reason = 'The company deleted its account.', updated_at = now() where id = f.id;

  -- the older crew portal signs in with an email link: that sign-in goes too, unless the same address is a client's account
  v_client := exists (select 1 from public.cleanguys_customers where lower(email) = v_email);
  insert into app.audit_log (actor, action, subject) values ('sub:' || f.id::text, 'sub.delete', f.id::text);
  insert into app.activity (kind, summary, url) values ('subcontractor', 'A subcontractor company deleted its account', '/staff/subcontractors/' || f.id::text);
  perform app.live_bump(array['subs', 'todos', 'activity', 'payouts', 'sub:' || f.id::text]);
  return jsonb_build_object('ok', true, 'files', v_files, 'sign_in', case when v_client then null else v_email end);
end $$;
revoke all on function app.sub_delete(jsonb) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'sub_bank' then return app.sub_bank(p);$old$, $new$    when 'sub_delete' then return app.sub_delete(p);
    when 'sub_bank' then return app.sub_bank(p);$new$);

update app.schema_marker set version = 275, applied_at = now();
