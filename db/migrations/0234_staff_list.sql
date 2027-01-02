-- 0234_staff_list: staff access follows the hub's list (platform REQ-150). See docs/changes. Tests: db/tests/03_internal_api.sql.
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

-- what a person does in the hub is for active staff whose access is not paused, as at the door
select pg_temp.patch_fn('app.api_action(jsonb)'::regprocedure, $o$where id::text = p ->> 'staff_id' and active)$o$, $n$where id::text = p ->> 'staff_id' and active and suspended_at is null)$n$);

update app.schema_marker set version = 234, applied_at = now();
