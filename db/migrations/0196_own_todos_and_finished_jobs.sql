-- 0196 To dos only for the people who can do them, and a finished job leaves no change request open (REQ-112).
-- Faults:
--   1. A change a client asked for (another day, more hours) stayed open when the job was started or finished. Its To do
--      stayed too, and a yes could still move the day of a finished job.
--   2. Every desk saw the To dos of the other desks, and could close them: "Pay out by e-Transfer, then mark this done"
--      books the payout as paid.
--   3. The Overview counted To dos that were put off, the list did not: two numbers for one thing.
--   4. A scheduled job that kept failing told every Admin each hour. Now once a day.
--   5. Finance got the To do and the Approve button of a payout above the Finance limit, which is always refused.
--   6. A salesperson got the To dos of a colleague's lead, which they cannot open.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzz_own_todos.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. The visit has begun: the day cannot move any more. The job is done: nothing about it is open. The client reads why
create function app.job_changes_over() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.job_change set status = 'withdrawn', decided_at = now(), answer = case kind when 'reschedule' then 'The visit went ahead on the day that was booked.' else 'The job was finished before we answered. Nothing was added.' end
   where job_id = new.id and status = 'waiting' and (kind = 'reschedule' or new.status in ('completed', 'invoiced', 'paid'));
  if found then
    update app.todo set done_at = now(), closed_by = 'rule' where job_id = new.id and kind = 'job_change' and done_at is null
      and not exists (select 1 from app.job_change x where x.job_id = new.id and x.status = 'waiting');
    perform app.live_bump(array['jobs', 'todos']);
  end if;
  return new;
end $$;
revoke execute on function app.job_changes_over() from public, anon, authenticated, service_role;
create trigger job_changes_over after update of status on public.cleanguys_jobs for each row
  when (new.status is distinct from old.status and new.status in ('en_route', 'in_progress', 'completed', 'invoiced', 'paid')) execute function app.job_changes_over();
-- the ones that are open today
with over as (
  update app.job_change c set status = 'withdrawn', decided_at = now(), answer = case c.kind when 'reschedule' then 'The visit went ahead on the day that was booked.' else 'The job was finished before we answered. Nothing was added.' end
    from public.cleanguys_jobs j where j.id = c.job_id and c.status = 'waiting' and (j.status in ('completed', 'invoiced', 'paid') or c.kind = 'reschedule' and j.status in ('en_route', 'in_progress')) returning c.id, c.job_id)
update app.todo t set done_at = now(), closed_by = 'rule' where t.kind = 'job_change' and t.done_at is null and t.job_id in (select job_id from over)
  and not exists (select 1 from app.job_change x where x.job_id = t.job_id and x.status = 'waiting' and x.id not in (select id from over));

-- 2. Your own desk's To dos, the ones given to you, and the ones for everybody. An Admin sees all. In Sales one given to a
-- colleague is the colleague's, unless they are away from the portal
create or replace function app.todo_seen(p_role text, p_person uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select p_role is null and p_person is null or exists (select 1 from app.staff s
    where s.id = nullif(current_setting('app.staff_id', true), '')::uuid and s.active and (s.role = 'admin' or s.owner or s.role = p_role and (p_role <> 'sales' or p_person is null
      or not exists (select 1 from app.staff o where o.id = p_person and o.active and o.suspended_at is null)) or s.id = p_person)) $$;
-- a salesperson can't open a colleague's lead, so its To dos go to the colleague, also when the lead changes hands or is merged
create function app.todo_lead_owner() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if tg_table_name = 'lead' then
    update app.todo set assignee = new.owner_id where lead_id = new.id and role = 'sales' and done_at is null and assignee is distinct from new.owner_id;
  else
    new.assignee := (select owner_id from app.lead where id = new.lead_id);
  end if;
  return new;
end $$;
revoke execute on function app.todo_lead_owner() from public, anon, authenticated, service_role;
create trigger todo_lead_owner before insert on app.todo for each row when (new.role = 'sales' and new.assignee is null and new.lead_id is not null) execute function app.todo_lead_owner();
create trigger todo_lead_moved before update of lead_id on app.todo for each row when (new.role = 'sales' and new.lead_id is not null and new.done_at is null and new.lead_id is distinct from old.lead_id) execute function app.todo_lead_owner();
create trigger lead_todo_owner after update of owner_id on app.lead for each row when (new.owner_id is distinct from old.owner_id) execute function app.todo_lead_owner();
update app.todo t set assignee = l.owner_id from app.lead l where l.id = t.lead_id and t.role = 'sales' and t.done_at is null and t.assignee is null and l.owner_id is not null;
-- the same for closing one and putting it off. The system's own rules name no person
create function app.todo_mine(p_id uuid) returns void language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if nullif(current_setting('app.staff_id', true), '') is not null and exists (select 1 from app.todo t where t.id = p_id and not app.todo_seen(t.role, t.assignee)) then
    raise exception 'This To-do belongs to another desk. They or an Admin can close it.' using errcode = '42501';
  end if;
end $$;
revoke execute on function app.todo_mine(uuid) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.todo_close(jsonb)'::regprocedure, $o$begin
  update app.todo set$o$, $n$begin
  perform app.todo_mine((p ->> 'id')::uuid);
  update app.todo set$n$);
select pg_temp.patch_fn('app.todo_snooze(jsonb)'::regprocedure, $o$  update app.todo set snoozed_until$o$, $n$  perform app.todo_mine((p ->> 'id')::uuid);
  update app.todo set snoozed_until$n$);

-- 3. One meaning of "open" for a person: not done, and not put off
select pg_temp.patch_fn('app.overview(jsonb)'::regprocedure, $o$where done_at is null and assignee = app.actor()$o$, $n$where done_at is null and (snoozed_until is null or snoozed_until <= now()) and assignee = app.actor()$n$);
select pg_temp.patch_fn('app.overview(jsonb)'::regprocedure, $o$where app.todo_seen(role, assignee) and done_at is null$o$, $n$where app.todo_seen(role, assignee) and (snoozed_until is null or snoozed_until <= now()) and done_at is null$n$);
select pg_temp.patch_fn('app.live_now(jsonb)'::regprocedure, $o$where app.todo_seen(role, assignee) and$o$, $n$where app.todo_seen(role, assignee) and (snoozed_until is null or snoozed_until <= now()) and$n$);

-- 4. One alert a day for a job that keeps failing
select pg_temp.patch_fn('app.job_log(jsonb)'::regprocedure, $o$      if v_fails = 3 then$o$, $n$      if v_fails = 3 and not exists (select 1 from app.alert a where a.code = 'staff_job_failed' and a.title like 'The scheduled task "' || (r ->> 'name') || '" %' and a.created_at > now() - interval '24 hours') then$n$);

-- 5. A payout above the Finance limit is an Admin's
insert into app.todo_rule (src, admin_only) values ('sub_payout', 'Above the Finance limit only an Admin approves a payout.'), ('referral_payout', 'Above the Finance limit only an Admin prepares a payout.');
create function app.payout_desk(p_cents bigint) returns text language sql stable set search_path = pg_catalog, pg_temp as $$
  select case when p_cents > app.setting_int('sub_payout_finance_limit_cents', 150000) then 'admin' else 'finance' end $$;
revoke execute on function app.payout_desk(bigint) from public, anon, authenticated, service_role;
select pg_temp.patch_fn(p.oid::regprocedure, $o$'sub_payout', 'finance', now()$o$, $n$'sub_payout', app.payout_desk(v_pay), now()$n$) from pg_proc p where p.oid = 'app.sub_job_finish'::regproc;
select pg_temp.patch_fn(p.oid::regprocedure, $o$'staff_payout_approval', array['finance']$o$, $n$'staff_payout_approval', array[app.payout_desk(v_pay)]$n$) from pg_proc p where p.oid = 'app.sub_job_finish'::regproc;
select pg_temp.patch_fn('app.referral_todo(uuid)'::regprocedure, $o$'referral_payout', 'finance', now()$o$, $n$'referral_payout', app.payout_desk(v_owed), now()$n$);
select pg_temp.patch_fn('app.referral_todo(uuid)'::regprocedure, $o$set title = v_title where$o$, $n$set title = v_title, role = app.payout_desk(v_owed) where$n$);
update app.todo t set role = 'admin' from app.sub_payout s where t.kind = 'sub_payout' and t.done_at is null and s.job_id = t.job_id and app.payout_desk(s.payout_cents) = 'admin';
select app.referral_todo(r.id) from app.referral_partner r where exists (select 1 from app.todo t where t.source = 'referral:' || r.id and t.done_at is null);
select pg_temp.patch_fn('app.referral_list(jsonb)'::regprocedure, $o$'rows', (select$o$, $n$'limit_cents', app.setting_int('sub_payout_finance_limit_cents', 150000), 'rows', (select$n$);

update app.schema_marker set version = 196, applied_at = now();
