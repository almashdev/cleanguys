-- 0207 Holiday greetings are on (almash REQ-132). The hub has sent the list of people who texted STOP, so nobody on it is greeted.
--   * Nothing goes out while our mailing address in Settings is empty, or before the list has arrived. An Admin stops all greetings with one switch.
--   * A greeting row holds a name and an email address. An account that is deleted leaves the greetings too.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- "Send offer emails" (marketing_on) starts birthday, prize and seasonal emails. It stays as it is: a greeting has its own switch.
create or replace function app.greeting_ready() returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_text('mailing_address') <> '' and exists (select 1 from app.notification_catalogue where code = 'holiday_greeting' and enabled) $$;
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $o$(category <> 'marketing' or app.setting_bool('marketing_on', false))$o$,
  $n$(category <> 'marketing' or template = 'holiday_greeting' or app.setting_bool('marketing_on', false))$n$);
update app.settings set hint = 'Birthday codes, prize reminders and seasonal reminders, only to clients who agreed. Needs the mailing address. Off: none are sent. Holiday greetings have their own switch under Promo codes.' where key = 'marketing_on';

select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $o$  insert into app.audit_log (actor, action, subject) values ('client', 'account.delete', md5(v_email));$o$,
  $n$  delete from app.greeting_send where email = v_email;
  insert into app.audit_log (actor, action, subject) values ('client', 'account.delete', md5(v_email));$n$);

update app.greeting_settings set enabled = true where id;

update app.schema_marker set version = 207, applied_at = now();
