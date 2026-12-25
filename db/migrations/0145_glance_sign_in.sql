-- 0145 Widgets and the Lock Screen card follow the sign-in (REQ-120). The minute tick asks with no session, so a crew phone whose
-- sign-in had ended (signed out with no signal, run out, or ended by the office) kept getting its card for up to 90 days. The
-- phone now keeps the hash of the crew sign-in it was opened with, and the tick gives it to nobody once that sign-in is over: its
-- card is taken away and no new one starts. A deleted client account takes its phones along.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
alter table app.glance_phone add column session text check (length(session) <= 200);
-- phones opened before this column are asked again at their next open
select pg_temp.patch_fn('app.glance_open(jsonb)'::regprocedure, $old$    -- ten phones a person$old$, $new$    update app.glance_phone set session = p ->> 'session' where token = btrim(p ->> 'token');
    -- ten phones a person$new$);
select pg_temp.patch_fn('app.glance_due(integer)'::regprocedure, $old$  with due as ($old$, $new$  -- signed out, run out or ended by the office: the phone is nobody's, so its card ends
  update app.glance_phone g set who = 'over:crew', start_token = null, checked_at = null
   where g.who like 'crew:%' and not exists (select 1 from app.sub_session s where s.token_sha256 = g.session and s.ended_at is null and s.expires_at > now());
  with due as ($new$);
select pg_temp.patch_fn('app.glance_facts(jsonb)'::regprocedure, $old$  elsif v_kind = 'crew' and not exists$old$, $new$  elsif v_kind = 'over' or v_kind = 'crew' and not exists$new$);
select pg_temp.patch_fn('app.client_delete(jsonb)'::regprocedure, $old$  update app.notification_outbox set status = 'suppressed'$old$, $new$  delete from app.glance_phone where who = 'client:' || v_email;
  delete from app.push_device where kind = 'client' and email = v_email;
  update app.notification_outbox set status = 'suppressed'$new$);

update app.schema_marker set version = 145, applied_at = now();
