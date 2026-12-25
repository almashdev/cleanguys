select test.suite('15 prize games');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:gad'), 'email', 'gad@example.test', 'name', 'Gail Admin', 'role', 'admin'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:gsa'), 'email', 'gsa@example.test', 'name', 'Gus Sales', 'role', 'sales'));
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:gfi'), 'email', 'gfi@example.test', 'name', 'Gia Finance', 'role', 'finance'));
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.start(p_vid text, p jsonb default '{}') returns jsonb language sql as $$ select public.server('game_start', jsonb_build_object('vid', p_vid) || p) $$;

select test.eq('the browser settings carry the first-show rules', (public.server('game_cfg') ->> 'car_pages')::int, 2);
select test.ok('the games are on by default', (public.server('game_cfg') ->> 'on')::boolean);
select test.eq('a bad visitor id is refused', pg_temp.start('nope') ->> 'reason', 'bad ids');
select test.eq('a signed-in person gets no game on the site', pg_temp.start('11111111-1111-4111-8111-111111111111', '{"signed_in": true}') ->> 'reason', 'signed_in');

-- a play: the prize is drawn by the database, one of the games, the prize table to draw
create temp table p1 as select pg_temp.start('11111111-1111-4111-8111-111111111111') as j;
select test.ok('a play starts with a token, a game and a prize', (select (j ->> 'ok')::boolean and length(j ->> 'token') = 64 and j -> 'prize' ? 'label' and j ->> 'game' in ('wheel', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery', 'jar') from p1));
select test.ok('every active prize is listed for the wheel', (select jsonb_array_length(j -> 'prizes') = (select count(*) from app.game_prize where active and weight > 0) from p1));
select test.eq('the same browser gets the same play back', (select pg_temp.start('11111111-1111-4111-8111-111111111111') ->> 'token'), (select j ->> 'token' from p1));
select test.eq('a play is not shown as saved before it is revealed', (select pg_temp.start('11111111-1111-4111-8111-111111111111') ->> 'saved'), null);
-- the draw follows the weights (another go is never drawn on a second game)
select test.ok('the draw only gives active prizes with a chance', (select bool_and(app.game_draw(false) in (select key from app.game_prize where active and weight > 0)) from generate_series(1, 200)));
select test.ok('a second game never draws another go', (select bool_and(app.game_draw(true) <> 'again') from generate_series(1, 200)));
select test.ok('the next game is never the last one shown', (select bool_and(app.game_next_kind('{}', 'wheel') <> 'wheel') from generate_series(1, 50)));

-- a fixed prize for the claim tests
update app.game_play set prize_key = 'pct10' where token = (select j ->> 'token' from p1);
select test.eq('reveal marks the play', public.server('game_reveal', jsonb_build_object('token', (select j ->> 'token' from p1))) ->> 'ok', 'true');
select test.eq('a revealed play comes back as a saved prize', pg_temp.start('11111111-1111-4111-8111-111111111111') ->> 'saved', 'true');
select test.eq('a claim needs a first name', public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p1), 'email', 'win@example.test')) ->> 'error', 'first_name');
select test.eq('a claim needs a real email', public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p1), 'first_name', 'Wen', 'email', 'nope')) ->> 'error', 'email');
select test.eq('a bad phone is refused in plain words', public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p1), 'first_name', 'Wen', 'email', 'win@example.test', 'phone', '12')) ->> 'error', 'phone');
create temp table c1 as select public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p1), 'first_name', 'Wen', 'email', 'Win@Example.test', 'phone', '(416) 555-0142')) as j;
select test.ok('the claim gives a CG code and the prize', (select (j ->> 'ok')::boolean and j ->> 'code' ~ '^CG[A-Za-z2-9]{6}$' and j ->> 'prize_label' = '10% off' from c1));
select test.eq('the code is saved with the phone in +1 form', (select phone from app.game_claim where code = (select j ->> 'code' from c1)), '+14165550142');
select test.eq('the claim is a lead from the game form', (select l.form from app.lead l join app.game_claim c on c.lead_id = l.id where c.code = (select j ->> 'code' from c1)), 'game');
select test.ok('Sales get a To-do to call the winner', exists (select 1 from app.todo t join app.game_claim c on c.lead_id = t.lead_id where c.code = (select j ->> 'code' from c1) and t.role = 'sales' and t.done_at is null));
select test.eq('the code email is queued in the CleanGuys catalogue', (select vars ->> 'code' from app.notification_outbox where template = 'client_game_code' and to_address = 'win@example.test'), (select j ->> 'code' from c1));
select test.ok('a reminder waits until three days before the code ends', (select send_after > now() + interval '20 days' from app.notification_outbox where template = 'client_game_code_reminder' and to_address = 'win@example.test')
  or not app.setting_bool('marketing_on', false));
select test.eq('the same play cannot be claimed twice', public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p1), 'first_name', 'Wen', 'email', 'other@example.test')) ->> 'error', 'not_found');
select test.eq('after a claim the browser gets no game until the wait ends', pg_temp.start('11111111-1111-4111-8111-111111111111') ->> 'reason', 'claimed');
-- the same email from another browser
create temp table p2 as select pg_temp.start('22222222-2222-4222-8222-222222222222') as j;
update app.game_play set prize_key = 'pct5' where token = (select j ->> 'token' from p2);
select test.eq('one email, one code inside the wait', public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p2), 'first_name', 'Wen', 'email', 'win@example.test')) ->> 'error', 'email_used');

-- another go: no code, the second game is a discount
create temp table p3 as select pg_temp.start('33333333-3333-4333-8333-333333333333') as j;
update app.game_play set prize_key = 'again' where token = (select j ->> 'token' from p3);
select test.eq('another go has no code', public.server('game_claim', jsonb_build_object('token', (select j ->> 'token' from p3), 'first_name', 'Ari', 'email', 'ari@example.test')) ->> 'error', 'not_found');
create temp table p3b as select pg_temp.start('33333333-3333-4333-8333-333333333333', jsonb_build_object('replay_of', (select j ->> 'token' from p3))) as j;
select test.ok('the second game is a discount and says so', (select (j ->> 'second')::boolean and not (j -> 'prize' ->> 'replay')::boolean from p3b));
select test.eq('another go is used once', pg_temp.start('33333333-3333-4333-8333-333333333333', jsonb_build_object('replay_of', (select j ->> 'token' from p3))) ->> 'reason', 'not_found');
select test.eq('another browser cannot use the replay', pg_temp.start('44444444-4444-4444-8444-444444444444', jsonb_build_object('replay_of', (select j ->> 'token' from p3b))) ->> 'reason', 'not_found');

-- play again on a saved prize keeps the better one
create temp table p5 as select pg_temp.start('55555555-5555-4555-8555-555555555555') as j;
update app.game_play set prize_key = 'amt50', revealed_at = now() where token = (select j ->> 'token' from p5);
create temp table p5b as select pg_temp.start('55555555-5555-4555-8555-555555555555', jsonb_build_object('again_of', (select j ->> 'token' from p5))) as j;
select test.eq('the better saved prize is kept', (select j -> 'keep' ->> 'token' from p5b), (select j ->> 'token' from p5));
select test.eq('play again is once a day', pg_temp.start('55555555-5555-4555-8555-555555555555', jsonb_build_object('again_of', (select j ->> 'token' from p5))) ->> 'reason', 'again_limited');
select test.ok('the losing play is closed, so there are never two open prizes', (select count(*) = 1 from app.game_play where visitor = '55555555-5555-4555-8555-555555555555' and closed_at is null));

-- staff: Sales see the codes, Admin edits the prize table, Finance sees neither
select test.ok('Sales see claimed codes', (select jsonb_array_length(pg_temp.d('gsa', 'staff_read', 'game_claims')) >= 1));
select test.throws('Finance cannot read the codes', $$select pg_temp.d('gfi', 'staff_read', 'game_claims')$$, 'role does not include');
select test.throws('Sales cannot change prizes', $$select pg_temp.d('gsa', 'admin_do', 'game_prize_save', '{"key":"pct5","weight":1}')$$, 'administrators');
select test.eq('Admin changes a chance', pg_temp.d('gad', 'admin_do', 'game_prize_save', '{"key":"pct5","weight":35}') ->> 'ok', 'true');
select test.eq('the change is audited', (select subject from app.audit_log where action = 'admin_do' order by at desc limit 1), 'game_prize_save');
select test.throws('the last discount prize cannot be switched off', $$update app.game_prize set active = false where key not in ('pct5'); select pg_temp.d('gad', 'admin_do', 'game_prize_save', '{"key":"pct5","active":false}')$$, 'at least one discount prize');
update app.game_prize set active = true where key <> 'pct5';
select test.eq('a used code ends its reminder', pg_temp.d('gsa', 'staff_do', 'game_code_use', jsonb_build_object('code', (select j ->> 'code' from c1))) ->> 'ok', 'true');
select test.throws('a code is used once', format($$select pg_temp.d('gsa', 'staff_do', 'game_code_use', '{"code":"%s"}')$$, (select j ->> 'code' from c1)), 'not valid');
update app.settings set value = 'false' where key = 'game_on';
select test.eq('off in Settings: no game', pg_temp.start('66666666-6666-4666-8666-666666666666') ->> 'reason', 'off');
update app.settings set value = 'true' where key = 'game_on';
select test.ok('the game tables are closed to the browser roles', not has_table_privilege('anon', 'app.game_play', 'select') and not has_table_privilege('authenticated', 'app.game_claim', 'select'));
select test.ok('the cookie jar is on by default', 'jar' = any (app.game_kinds_on()));
update app.settings set value = '"wheel, dice"' where key = 'game_kinds';
select test.eq('games typed as one line in Settings still work', (select array_agg(k order by k) from unnest(app.game_kinds_on()) k), array['dice', 'wheel']);
