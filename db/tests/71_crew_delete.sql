select test.suite('71 crew company deletes its account');
\ir _jobs.psql
create or replace function pg_temp.crew(p_tag text) returns uuid language plpgsql as $$
declare v uuid;
begin
  perform public.server('sub_apply', jsonb_build_object('company', 'Crew ' || p_tag, 'contact', 'Pat ' || p_tag, 'email', p_tag || '@example.test', 'phone', '416 555 0150', 'services', '["gutter-cleaning"]'::jsonb, 'areas', '["ajax"]'::jsonb));
  select id into v from public.cleanguys_fleets where owner_email = p_tag || '@example.test';
  update public.cleanguys_fleets set status = 'active' where id = v;
  insert into app.sub_session (token_sha256, fleet_id, expires_at) values (pg_temp.sha('del-' || p_tag), v, now() + interval '1 day');
  return v;
end $$;
create or replace function pg_temp.del(p_tag text, p_confirm text default 'DELETE') returns jsonb language sql as $$
  select public.server('sub_delete', jsonb_build_object('session', pg_temp.sha('del-' || p_tag), 'confirm', p_confirm)) $$;
create temp table d (tag text primary key, id uuid);
insert into d values ('gone', pg_temp.crew('gone')), ('busy', pg_temp.crew('busy')), ('owed', pg_temp.crew('owed'));
insert into app.push_device (token, kind, fleet_id, platform) values (repeat('t', 40), 'crew', (select id from d where tag = 'gone'), 'ios');
insert into app.sub_document (fleet_id, kind, file_key, expires_on) values ((select id from d where tag = 'gone'), 'wsib', 'sub-docs/2027/01/a.pdf', current_date + 90);
insert into app.meeting_link (fleet_id) values ((select id from d where tag = 'gone'));
create temp table j as select pg_temp.booked('del.client@example.test', 5) as id;
update public.cleanguys_jobs set fleet_id = (select id from d where tag = 'busy'), status = 'scheduled' where id = (select id from j);

select test.throws('the word must be typed', $$select pg_temp.del('gone', 'yes')$$, 'Type DELETE');
select test.throws('no deleting with a job booked', $$select pg_temp.del('busy')$$, 'still booked');
update public.cleanguys_jobs set fleet_id = (select id from d where tag = 'owed'), status = 'completed' where id = (select id from j);
insert into app.sub_payout (job_id, fleet_id, gross_cents, payout_cents, kept_cents, rule) values ((select id from j), (select id from d where tag = 'owed'), 10000, 8000, 2000, 'margin');
select test.throws('no deleting while a payout is on its way', $$select pg_temp.del('owed')$$, 'still on its way');
select test.eq('a refusal erases nothing', (select name from public.cleanguys_fleets where id = (select id from d where tag = 'owed')), 'Crew owed');

create temp table r as select pg_temp.del('gone') as x;
select test.eq('the answer lists the files to remove', (select x -> 'files' ->> 0 from r), 'sub-docs/2027/01/a.pdf');
select test.eq('the company is erased', (select name || ':' || status || ':' || coalesce(phone, '-') || ':' || coalesce(contact_name, '-') from public.cleanguys_fleets where id = (select id from d where tag = 'gone')), 'Deleted company:declined:-:-');
select test.eq('its address is gone', (select count(*) from public.cleanguys_fleets where owner_email = 'gone@example.test'), 0::bigint);
select test.eq('alerts, documents and sessions are gone', (select count(*) from app.push_device where fleet_id = (select id from d where tag = 'gone'))
  + (select count(*) from app.sub_document where fleet_id = (select id from d where tag = 'gone')) + (select count(*) from app.sub_session where fleet_id = (select id from d where tag = 'gone')), 0::bigint);
select test.eq('its booking link is gone', (select count(*) from app.meeting_link where fleet_id = (select id from d where tag = 'gone')), 0::bigint);
select test.eq('it is in the audit log', (select count(*) from app.audit_log where action = 'sub.delete'), 1::bigint);
select test.throws('the session no longer works', $$select pg_temp.del('gone')$$, 'Sign in again');
select test.lives('the same address can apply again', $$select public.server('sub_apply', '{"company":"Crew gone","contact":"Pat","email":"gone@example.test","phone":"4165550150","services":["gutter-cleaning"],"areas":["ajax"]}')$$);
-- the privacy words about the app are a draft: the site keeps showing the approved text until an Admin approves them
select test.eq('the new privacy version waits for an Admin', (select bool_and(approved_at is null) from app.legal_text where slug = 'privacy' and body_md like '%## Crew companies%'), true);
create temp table v1 as select approved_at from app.legal_text where slug = 'privacy' and version = 1;
update app.legal_text set approved_at = now() where slug = 'privacy' and version = 1;
select test.eq('the site shows the approved text, not the draft', (select public.server('legal_current', '{"slug":"privacy"}') ->> 'body_md' like '%## Crew companies%'), false);
-- put back: other tests read which privacy text is shown
update app.legal_text set approved_at = (select approved_at from v1) where slug = 'privacy' and version = 1;
