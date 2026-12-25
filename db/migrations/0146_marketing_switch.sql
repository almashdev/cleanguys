-- 0146 Offer emails wait for an Admin's switch (REQ-130). Until now only an empty mailing address held them back, so filling the
-- address for receipts would have started them. Off by default; the mailing address is still needed as well.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
insert into app.settings (key, value, section, label, hint, is_public) values
  ('marketing_on', 'false', 'email', 'Send offer emails', 'Birthday codes, prize reminders and seasonal reminders, only to clients who agreed. Needs the mailing address. Off: none are sent.', false);
update app.settings set hint = 'Shown in email footers, receipts and dispute packs. Offer emails need it, and their own switch.' where key = 'mailing_address';
select pg_temp.patch_fn('app.notify(text, text, jsonb, text, timestamptz)'::regprocedure, $old$if app.setting_text('mailing_address') = '' then return null; end if;$old$,
  $new$if app.setting_text('mailing_address') = '' or not app.setting_bool('marketing_on', false) then return null; end if;$new$);
-- switched off again: what already waits stays where it is
select pg_temp.patch_fn('app.outbox_claim(integer)'::regprocedure, $old$where status = 'queued' and send_after <= now()$old$,
  $new$where status = 'queued' and send_after <= now() and (category <> 'marketing' or app.setting_bool('marketing_on', false))$new$);
select pg_temp.patch_fn('app.season_preview(jsonb)'::regprocedure, $old$app.setting_text('mailing_address') <> ''$old$, $new$app.setting_text('mailing_address') <> '' and app.setting_bool('marketing_on', false)$new$);

update app.schema_marker set version = 146, applied_at = now();
