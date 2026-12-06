-- 0063: site errors, self-healing and the Admin's quiet inbox, through the site's only entry (public.server). The kit's
-- own tests (node_modules/@almash/kit/src/sql/tests/16 to 18) cover each rule; this checks the wiring here.
select test.suite('r50 self heal');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000005a1', 'heal-admin@example.test', 'Hana Admin', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000005a2', 'heal-staff@example.test', 'Sol Staff', 'sales', false, true);
set role service_role;
select test.eq('a crash is logged through the entry', public.server('kit_site_error_log', '{"p": {"kind": "crash", "path": "/x?y=1", "message": "Minified React error #418"}}') #>> '{}', 'ok');
select test.eq('the tick report hands back reruns', public.server('kit_heal_tick_report', '{"p": [{"name": "job_seo_stats", "ok": false, "error": "timeout"}]}'), '[]'::jsonb);
select test.ok('the engine runs', public.server('kit_job_heal', '{}') ? 'ran');
select test.eq('the job is queued to run again', public.server('kit_heal_tick_report', '{"p": []}'), '["job_seo_stats"]'::jsonb);
select test.ok('an Admin reads self-healing', jsonb_array_length(public.server('kit_heal_status', '{"p_by": "00000000-0000-4000-8000-0000000005a1"}') -> 'playbooks') > 10);
select test.throws('staff cannot', $$select public.server('kit_heal_status', '{"p_by": "00000000-0000-4000-8000-0000000005a2"}')$$, 'Only an Admin');
select test.eq('the sweep runs', public.server('kit_crash_todos_sweep', '{}'), '0'::jsonb);
select test.ok('an Admin reads the email rules', jsonb_typeof(public.server('kit_admin_email_rules_read', '{"p_by": "00000000-0000-4000-8000-0000000005a1"}')) = 'array');
select test.eq('nothing waits for the daily email yet', jsonb_array_length(public.server('kit_admin_digest_due', '{}')), 0);
select test.throws('the server role has no direct grant', $$select app.job_heal()$$, 'permission denied');
reset role;
insert into app.notification_outbox (to_address, subject, html, body_text, category, template) values ('heal-admin@example.test', 'A quote was accepted', 'x', 'x', 'staff', 'staff_quote_accepted');
select test.eq('an Admin''s ordinary staff email waits for the daily email', (select status from app.notification_outbox where to_address = 'heal-admin@example.test'), 'suppressed');
select test.eq('as one line', (select count(*)::int from app.admin_digest_line where subject = 'A quote was accepted'), 1);
delete from app.site_error;
update app.admin_digest_line set created_at = now() - interval '2 days' where subject = 'A quote was accepted';
select jsonb_agg(id)::text as cg_ids from app.admin_digest_line where subject = 'A quote was accepted' \gset
set role service_role;
select test.eq('the daily email is queued in this brand''s template', public.server('kit_admin_digest_queue', jsonb_build_object('p_staff', '00000000-0000-4000-8000-0000000005a1', 'p_to', 'heal-admin@example.test',
  'p_vars', '{"items": [{"line": "A quote was accepted", "more": 0}], "count": 1}'::jsonb, 'p_ids', (:'cg_ids')::jsonb)), '1'::jsonb);
reset role;
select test.eq('and it is not held back', (select status from app.notification_outbox where template = 'admin_digest' and to_address = 'heal-admin@example.test'), 'queued');
