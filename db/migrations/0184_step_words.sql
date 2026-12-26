-- 0184 The To-do to call after the last reminder says that the step is still open (REQ-112). It read "Call Sam: bank account added"
-- for an account that is missing, and it named three emails when a pause of the site can make it fewer.
-- docs/changes/2026-12-26-0184_step_words.md. Test: db/tests/99_zzzzz_suppliers.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.crew_steps_tick(timestamptz)'::regprocedure, $old$': ' || lower($old$, $new$', still open: ' || lower($new$);
select pg_temp.patch_fn('app.crew_steps_tick(timestamptz)'::regprocedure, $old$'Three emails did not help. '$old$, $new$'The reminder emails did not help. '$new$);
update app.schema_marker set version = 184, applied_at = now();
