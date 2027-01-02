-- 0270_say_available: a day, a time and a crew are "available", never "free" (owner rule). See docs/changes/0270_say_available.md.
-- "Free" stays where something costs nothing: a quote, a visit that makes a job right, a cancellation in time, a site address.
-- Names of functions and keys stay.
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

select pg_temp.patch_fn('app.job_schedule(jsonb)'::regprocedure, 'This crew is not free then:', 'This crew is not available then:');
select pg_temp.patch_fn('app.job_date_propose(jsonb)'::regprocedure, 'The crew is not free then:', 'The crew is not available then:');
select pg_temp.patch_fn('app.job_change_ask(jsonb)'::regprocedure, 'Your crew is not free that day. Choose one of the nearest free days', 'Your crew is not available that day. Choose one of the nearest available days');
select pg_temp.patch_fn('app.job_offer_make(jsonb)'::regprocedure, 'in this area is free that day', 'in this area is available that day');
select pg_temp.patch_fn('app.job_ready(public.cleanguys_jobs,boolean)'::regprocedure, '''Crew free at that time''', '''Crew available at that time''');
select pg_temp.patch_fn('app.job_recurring()'::regprocedure, 'the usual company is not free', 'the usual company is not available');
select pg_temp.patch_fn('app.weather_save(jsonb)'::regprocedure, 'Next fine day with the crew free: ', 'Next fine day with the crew available: ');
select pg_temp.patch_fn('app.weather_save(jsonb)'::regprocedure, 'No fine day with the crew free in the forecast yet.', 'No fine day with the crew available in the forecast yet.');
select pg_temp.patch_fn('app.date_proposal_over(app.date_proposal,public.cleanguys_jobs,text)'::regprocedure, 'the crew is no longer free on', 'the crew is no longer available on');
select pg_temp.patch_fn('app.sub_offer_answer(jsonb)'::regprocedure, 'Free the time on your Calendar page', 'Make room on your Calendar page');
select pg_temp.patch_fn('app._agent_door(uuid,text,text,jsonb)'::regprocedure, 'shows as free that day', 'shows as available that day');
select pg_temp.patch_fn('app._agent_own_tool(uuid,text,jsonb)'::regprocedure, 'The company is not free that day: %. Answer no and name its next free day', 'The company is not available that day: %. Answer no and name its next available day');

update app.settings set hint = replace(hint, 'whether a company is free', 'whether a company is available') where key = 'sched_travel_minutes';
update app.settings set hint = replace(hint, '(when free)', '(when it is available)') where key = 'recurring_lead_days';
update app.notification_catalogue set trigger = replace(trigger, 'it is not free', 'it is not available') where code = 'staff_calendar_conflict';
update app.hub_door_allow set label = 'Who is available' where name = 'sched_free';

update app.schema_marker set version = 270, applied_at = now();
