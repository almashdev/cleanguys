-- 0155 (almash REQ-050): a visitor who got an automatic answer and then taps "Talk to a person" waits again.
-- The automatic answer had closed the conversation in the reply watch and the tap is no message, so no agent was given the chat and
-- no To do was opened after ten minutes. Found with a test chat on the live site.
-- Test: db/tests/99_zzz_chat_asks_person.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- the reply watch (kit reply-watch.sql.tmpl): the handover line opens the conversation again, from that moment
select pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
  $old$  if coalesce((r -> 'meta' ->> 'staff_only')::boolean, false) or$old$,
  $new$  if coalesce((r -> 'meta' ->> 'handoff')::boolean, false) then
    perform app.reply_in(jsonb_build_object('channel', tg_argv[0], 'ref', v_ref, 'at', v_at));
    return new;
  end if;
  if coalesce((r -> 'meta' ->> 'staff_only')::boolean, false) or$new$);

-- the chats that wait for the agents: the handover line counts as the visitor asking
select pg_temp.patch_fn('app._agent_chats_waiting()'::regprocedure,
  $old$and m.sender = 'visitor' and m.id > coalesce($old$,
  $new$and (m.sender = 'visitor' or m.sender = 'ai' and coalesce((m.meta ->> 'handoff')::boolean, false)) and m.id > coalesce($new$);
update app.schema_marker set version = 155, applied_at = now();
