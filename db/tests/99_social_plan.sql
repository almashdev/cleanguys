-- social plan (migration 0089, on the kit since 0090: almash REQ-008, REQ-078): next month's posts are written once per channel with a pillar, a format
-- and a time; Sales approve, edit, write again or set aside; nothing is marked posted unapproved.
select test.suite('social plan');
insert into app.staff (id, email, name, role, owner, active) values
  (test.id('staff:social-sales'), 'social-sales@example.test', 'Sol Sales', 'sales', false, true),
  (test.id('staff:social-dispatch'), 'social-dispatch@example.test', 'Dee Dispatch', 'dispatch', false, true) on conflict (id) do nothing;
select app.social_generate('{"month": "2027-03-01"}') as sg \gset
select test.eq('a month is written for each channel', (:'sg'::jsonb ->> 'created')::integer, 36);
select test.ok('spread over the month, three formats, a time on each',
  (select count(distinct channel) = 3 and min(day) = '2027-03-01' and max(day) <= '2027-03-31' and count(distinct format) = 3 and bool_and(post_time is not null) from app.social_plan_post where month = '2027-03-01'));
select test.ok('TikTok posts are videos', (select bool_and(format = 'video') from app.social_plan_post where month = '2027-03-01' and channel = 'tiktok'));
select test.ok('Instagram captions carry the hashtags', (select bool_and(caption like '%#exteriorcleaning%') from app.social_plan_post where month = '2027-03-01' and channel = 'instagram'));
select test.ok('Sales get a To-do and an email', exists (select 1 from app.todo where source = 'social:2027-03-01' and done_at is null and role = 'sales')
  and exists (select 1 from app.notification_outbox where template = 'staff_social_plan_ready' and to_address = 'social-sales@example.test'));
select test.eq('a second run writes nothing', (app.social_generate('{"month": "2027-03-01"}') ->> 'created')::integer, 0);
select id as sp from app.social_plan_post where month = '2027-03-01' order by day, channel limit 1 \gset
select test.throws('Dispatch do not see the plan', format($$select public.door(%L, 'aal2', 'staff_read', 'social', '{"month": "2027-03-01"}')$$, test.id('staff:social-dispatch')), 'role');
select test.eq('Sales see the queue', jsonb_array_length(public.door(test.id('staff:social-sales'), 'aal2', 'staff_read', 'social', '{"month": "2027-03-01"}') -> 'rows'), 36);
select test.throws('nothing is marked posted unapproved', format($$select public.door(%L, 'aal2', 'staff_do', 'social_decide', '{"id": "%s", "do": "posted"}')$$, test.id('staff:social-sales'), :'sp'), 'Approve');
select test.throws('not even straight in the table', format($$update app.social_plan_post set status = 'posted' where id = %L$$, :'sp'), 'Approve');
select caption as c0 from app.social_plan_post where id = :'sp' \gset
select public.door(test.id('staff:social-sales'), 'aal2', 'staff_do', 'social_decide', jsonb_build_object('id', :'sp', 'do', 'regenerate'));
select test.ok('writing again changes the words and keeps the day', (select caption <> :'c0' and status = 'draft' and day = '2027-03-01' from app.social_plan_post where id = :'sp'));
select public.door(test.id('staff:social-sales'), 'aal2', 'staff_do', 'social_decide', jsonb_build_object('id', :'sp', 'do', 'approve'));
select public.door(test.id('staff:social-sales'), 'aal2', 'staff_do', 'social_decide', jsonb_build_object('id', :'sp', 'do', 'posted', 'url', 'https://example.test/p/1'));
select test.eq('an approved post is marked posted with its link', (select status || ' ' || posted_url from app.social_plan_post where id = :'sp'), 'posted https://example.test/p/1');
select test.throws('an edit needs a sentence', format($$select public.door(%L, 'aal2', 'staff_do', 'social_decide', '{"id": "%s", "do": "save", "caption": "short"}')$$, test.id('staff:social-sales'),
  (select id from app.social_plan_post where month = '2027-03-01' and status = 'draft' limit 1)), 'sentence');
select public.door(test.id('staff:social-sales'), 'aal2', 'staff_do', 'social_decide', jsonb_build_object('id', (select id from app.social_plan_post where month = '2027-03-01' and status = 'draft' limit 1), 'do', 'approve_all'));
select test.eq('approve all leaves no draft', (select count(*)::int from app.social_plan_post where month = '2027-03-01' and status = 'draft'), 0);
select test.ok('and the To-do closes', not exists (select 1 from app.todo where source = 'social:2027-03-01' and done_at is null));
select test.ok('the decision is in the audit log', exists (select 1 from app.audit_log where action = 'staff_do' and subject = 'social_decide'));
select test.eq('the table has no browser grant', has_table_privilege('anon', 'app.social_plan_post', 'select') or has_table_privilege('authenticated', 'app.social_plan_post', 'select'), false);
-- 0090: the hub lists each draft and decides it as the signed-in staff member
select app.social_generate('{"month": "2027-04-01"}');
select test.ok('the hub approvals feed lists the drafts', (select count(*) = 36 from jsonb_array_elements(app.internal_approvals()) x where x ->> 'kind' = 'social_post'));
select id as hp from app.social_plan_post where month = '2027-04-01' order by day, channel limit 1 \gset
select app.internal_approval_decide(test.id('staff:social-sales'), 'social_post:' || :'hp', true, null);
select test.eq('approved from the hub', (select status from app.social_plan_post where id = :'hp'), 'approved');
select test.throws('Dispatch cannot decide from the hub', format($$select app.internal_approval_decide(%L, 'social_post:%s', false, 'not for us')$$, test.id('staff:social-dispatch'),
  (select id from app.social_plan_post where month = '2027-04-01' and status = 'draft' limit 1)), 'role');
select test.eq('the decision names who', (public.door(test.id('staff:social-sales'), 'aal2', 'staff_read', 'social', '{"month": "2027-04-01"}') -> 'rows' -> 0 ->> 'by'), 'Sol Sales');
