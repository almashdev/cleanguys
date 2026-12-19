-- REQ-103 Lens (0085, kit 0.41.1): the recorder goes through public.server, Sales reads and watches through the door, Dispatch may not, a signed-in client keeps clicks only.
select test.suite('lens');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000103e1', 'lens-sales@example.test', 'Lena Sales', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000103e2', 'lens-dispatch@example.test', 'Dev Dispatch', 'dispatch', false, true);
set role service_role;
select public.server('lens_ingest', '{"sid": "10000000-0000-4000-8000-0000000103e1", "pv": "20000000-0000-4000-8000-0000000103e1", "visitor": "vkey-lens-0001", "path": "/services", "dev": "phone", "vw": 390, "vh": 800, "dh": 2400, "start": true, "channel": "chatgpt", "grp": "ai", "clicks": [{"k": "d", "x": 300, "y": 900, "sel": "div.card"}]}');
select public.server('lens_ingest', '{"sid": "10000000-0000-4000-8000-0000000103e2", "pv": "20000000-0000-4000-8000-0000000103e2", "visitor": "vkey-lens-0002", "signed_in": true, "path": "/services", "dev": "phone", "z": "H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA="}');
select test.eq('the recorder reads its state through the entry', jsonb_typeof(public.server('lens_state', '{}')), 'object');
select test.eq('the hourly job runs through the entry', jsonb_typeof(public.server('job_lens_housekeeping', '{}')), 'object');
select test.eq('the server role has no direct grant on the recordings', has_table_privilege('service_role', 'app.lens_recording', 'select'), false);
reset role;
select test.eq('Sales sees the AI visit through the door', (select (x ->> 'sessions')::int from jsonb_array_elements(app.door('00000000-0000-4000-8000-0000000103e1', 'aal2', 'staff_read', 'lens', '{"name": "lens_overview", "p": {"days": 7}}') -> 'channels') x where x ->> 'channel' = 'chatgpt'), 1);
select test.eq('Sales may watch a live visitor', (app.door('00000000-0000-4000-8000-0000000103e1', 'aal2', 'staff_do', 'lens', '{"name": "lens_watch", "p": {"session": "10000000-0000-4000-8000-0000000103e1"}}') ->> 'ok')::boolean, true);
select test.throws('Dispatch has no Lens', $$select app.door('00000000-0000-4000-8000-0000000103e2', 'aal2', 'staff_read', 'lens', '{"name": "lens_live"}')$$, 'role');
select test.throws('a signed-in client is never watched', $$select app.door('00000000-0000-4000-8000-0000000103e1', 'aal2', 'staff_do', 'lens', '{"name": "lens_watch", "p": {"session": "10000000-0000-4000-8000-0000000103e2"}}')$$, 'signed in');
select test.eq('a signed-in client has no page copy', (select count(*) from app.lens_recording where session_id = '10000000-0000-4000-8000-0000000103e2'), 0::bigint);
select test.eq('the watch is in the audit log', (select count(*) from app.audit_log where action = 'lens_watch'), 1::bigint);
select test.eq('browser roles cannot call the recorder', has_function_privilege('anon', 'app.lens_ingest(jsonb)', 'execute'), false);
select test.throws('Lens through the door needs the second step', $$select app.lens_read('00000000-0000-4000-8000-0000000103e1', 'aal1', 'lens_overview', '{}')$$, 'second step');
select test.ok('the newest privacy policy names Lens', (select body_md like '%## Page analytics%' from app.legal_text where slug = 'privacy' order by version desc limit 1));
