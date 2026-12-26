-- 0200 A chat that ended no longer stands on the list of people who wait, and a chat an agent answered does not stay open for ever (REQ-050).
-- Test: 99_zzzzzzzzzzzz_agents_always.sql, at its end.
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

-- a chat that a person closed is dealt with, and so is one left a week ago with no address on it. One closed by itself that has an email or a phone still owes an answer
select pg_temp.patch_fn('app._agent_person_wrote(text,timestamptz)'::regprocedure, $o$  select exists (select 1 from app.chat_message m$o$, $n$  select exists (select 1 from app.chat_conversation c where split_part(p_conv, ':', 1) = 'chat' and c.id::text = split_part(p_conv, ':', 2) and c.status = 'closed' and c.closed_at > p_since
                   and (c.closed_reason = 'staff' and not coalesce(app.is_agent(c.closed_by), false) or c.closed_reason = 'visitor_left' and c.email is null and c.phone is null and c.closed_at < now() - interval '7 days'))
      or exists (select 1 from app.chat_message m$n$);
-- a chat an agent answered ends too, a week after its last word. With an email or a phone its To do stays
select pg_temp.patch_fn('app.job_chat_auto_close(timestamptz)'::regprocedure, $o$where c.status in ('ai', 'waiting') and c.last_message_at$o$, $n$where (c.status in ('ai', 'waiting') or c.status = 'human' and app.is_agent(c.assigned_to) and c.last_message_at < p_now - interval '7 days') and c.last_message_at$n$);
-- our own test chats, by the words we wrote in them: they wait for nobody
update app.chat_conversation c set status = 'closed', closed_at = now(), closed_reason = 'staff'
 where c.closed_reason is distinct from 'staff' and exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' and m.body ilike '%test by our own team%');

update app.schema_marker set version = 200, applied_at = now();
