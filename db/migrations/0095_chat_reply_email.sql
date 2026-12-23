-- 0095 REQ-035: a staff answer in the live chat is emailed to a visitor who has left the page and left an email. The kit
-- (0.49.0, StaffDb.away) decides when; app.notify queues it once per chat and ten minutes. Test: db/tests/63_kit_chat.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.notification_catalogue (code, audience, category, label, trigger, urgent) values
  ('client_chat_reply', 'client', 'transactional', 'A reply to your chat', 'Staff answer a live chat after the visitor left the page and left an email.', false);

select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'kit_chat_staff_do' then$old$,
  $new$    when 'kit_chat_reply_email' then return to_jsonb(app.notify('client_chat_reply', p ->> 'to', jsonb_build_object('first_name', split_part(coalesce(p ->> 'name', ''), ' ', 1), 'message', left(p ->> 'message', 2000)), p ->> 'once'));
    when 'kit_chat_staff_do' then$new$);

update app.schema_marker set version = 95, applied_at = now();
