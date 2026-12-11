-- 0079 Native app hardening (REQ-094). Two changes:
-- 1. Setting `app_attest_required` (on by default): the signed-out forms of the native app need a device check (Apple
--    App Attest or Google Play Integrity, src/server/attest.ts) on top of the rate limits. `app_attest_policy` lets the
--    server read it; any error there counts as "required" (fail closed).
-- 2. `fee_evidence_attach` answers a check-only call: the role, the fee or claim and its job are checked and the job id
--    is returned before any file is stored, so the server stores files only for a job the person may add evidence to,
--    under the job the database names (not the one the phone sent).
insert into app.settings (key, value, section, label, hint, is_public) values
  ('app_attest_required', 'true', 'security', 'App forms need the phone check', 'On: a quote, contact or sign-up form sent from the app is refused unless the phone proves it runs the real CleanGuys app (Apple App Attest or Google Play Integrity). Off: the rate limits alone stand. Keep it on.', false)
on conflict (key) do nothing;

create function app.app_attest_policy(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('required', app.setting_bool('app_attest_required', true)) $$;
revoke all on function app.app_attest_policy(jsonb) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'staff_app_session_end' then return app.staff_app_session_end(p);$old$,
  $new$    when 'staff_app_session_end' then return app.staff_app_session_end(p);
    when 'app_attest_policy' then return app.app_attest_policy(p);$new$);
select pg_temp.patch_fn('app.fee_evidence_attach(jsonb)'::regprocedure, $old$    v_job := c.job_id;
  end if;
  for k in$old$,
  $new$    v_job := c.job_id;
  end if;
  if coalesce(p ->> 'check_only', '') = 'true' then return jsonb_build_object('job_id', v_job); end if;
  for k in$new$);

update app.schema_marker set version = 79, applied_at = now();
