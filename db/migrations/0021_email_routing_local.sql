-- email_routing_local: CleanGuys' side of the kit's email routing by category (kit 0.1.2).
--   account emails get the category "account"; staff mail stays "staff"; client mail "transactional";
--   a person who unsubscribed still gets transactional mail (only a bounce or a complaint stops everything);
--   the tick is handed the two lists apart (suppressed, unsubscribed);
--   the kit's new helpers stay internal: the service role still calls only public.server and public.door.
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

alter table app.notification_catalogue drop constraint notification_catalogue_category_check;
alter table app.notification_catalogue add constraint notification_catalogue_category_check
  check (category in ('transactional', 'booking', 'payment', 'account', 'staff', 'owner', 'order', 'marketing'));
update app.notification_catalogue set category = 'account' where code like 'account\_%';

select pg_temp.patch_fn('app.notify(text, text, jsonb, text, timestamptz)'::regprocedure,
  'if exists (select 1 from app.email_suppression s where s.address = v_to) then return null; end if;',
  'if not app.email_may_send(v_to, c.category) then return null; end if;');
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure,
  $old$'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where address in (select r ->> 'to_address' from jsonb_array_elements(v) r)),$old$,
  $new$'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason in ('bounce', 'complaint') and address in (select r ->> 'to_address' from jsonb_array_elements(v) r)),
    'unsubscribed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason = 'unsubscribe' and address in (select r ->> 'to_address' from jsonb_array_elements(v) r)),$new$);
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure,
  $old$'ses_enabled', app.setting_bool('ses_enabled', true),$old$,
  $new$'ses_enabled', app.setting_bool('ses_enabled', true), 'transactional_fallback', app.setting_bool('email_transactional_fallback', false),$new$);
-- one suppression rule: ours now uses the kit's (a bounce or complaint replaces an unsubscribe, never the reverse)
create or replace function app.suppress(p_address text, p_reason text) returns void language sql security definer set search_path = '' as $$
  select app.email_suppress(p_address, p_reason) $$;
select pg_temp.patch_fn('app.unsubscribe(text)'::regprocedure,
  $old$  update app.notification_outbox set status = 'suppressed' where to_address = v_address and status = 'queued' and category = 'marketing';
$old$, '');

insert into app.settings (key, value, section, label, hint) values
  ('email_transactional_fallback', 'false', 'email', 'Let Resend carry client and staff mail while Amazon SES cannot send', 'Off: such mail waits for SES. On: it uses the Resend daily allowance meanwhile. Marketing always goes through Resend only.');

revoke all on function app.email_may_send(text, text), app.email_suppress(text, text), app.notification_outbox_guard() from public, anon, authenticated, service_role;

update app.schema_marker set version = 21, applied_at = now();
