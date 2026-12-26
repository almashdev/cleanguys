select test.suite('41 client login');
-- 0164: the one-use link or code a client signs in with
create function pg_temp.sha(p text) returns text language sql as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.ask(p_email text, p_token text, p_more jsonb default '{"link": "https://cleanguys.ca/account/login/x"}') returns jsonb language sql as $$
  select public.server('client_login_begin', jsonb_build_object('email', p_email, 'token_sha256', pg_temp.sha(p_token)) || p_more) $$;
create function pg_temp.finish(p_token text) returns text language sql as $$ select public.server('client_login_finish', jsonb_build_object('token_sha256', pg_temp.sha(p_token))) ->> 'email' $$;
create function pg_temp.sent(p_email text) returns bigint language sql as $$ select count(*) from app.notification_outbox where to_address = p_email $$;

select test.eq('a link is asked for', pg_temp.ask('Link@Example.test ', 'l1') ->> 'ok', 'true');
select test.eq('one email goes out, to that address', pg_temp.sent('link@example.test'), 1::bigint);
select test.eq('and is about the account', (select category || '/' || template from app.notification_outbox where to_address = 'link@example.test'), 'account/account_sign_in_link');
select test.eq('only the hash is kept', (select count(*) from app.client_login where token_sha256 = pg_temp.sha('l1')), 1::bigint);
select test.eq('it gives the address it was sent to', pg_temp.finish('l1'), 'link@example.test');
select test.throws('and works once', $$ select pg_temp.finish('l1') $$, 'used or has expired');
select test.throws('a made-up link does not work', $$ select pg_temp.finish('nope') $$, 'used or has expired');
select test.throws('nor does nothing at all', $$ select public.server('client_login_finish', '{}') $$, 'used or has expired');

select pg_temp.ask('late@example.test', 'late');
update app.client_login set expires_at = now() - interval '1 second' where email = 'late@example.test';
select test.throws('a link past its minutes does not work', $$ select pg_temp.finish('late') $$, 'used or has expired');

select pg_temp.ask('code@example.test', 'c1', '{"subject": "Your code", "html": "<p>x</p>", "text": "x"}');
select test.eq('the app gets a code in its own email', (select subject || '/' || category from app.notification_outbox where to_address = 'code@example.test'), 'Your code/account');
select test.eq('and the code works the same way', pg_temp.finish('c1'), 'code@example.test');

select test.throws('an address must look like one', $$ select pg_temp.ask('nobody', 'x1') $$, 'does not look right');
select test.throws('a token must be a hash', $$ select public.server('client_login_begin', '{"email": "a@example.test", "token_sha256": "abc", "link": "x"}') $$, 'Try again');
select test.throws('nothing is made without an email to send', $$ select pg_temp.ask('a@example.test', 'x2', '{}') $$, 'Try again');

select pg_temp.ask('many@example.test', 'm' || n) from generate_series(1, 5) n;
select test.eq('the sixth in an hour gets the same answer', pg_temp.ask('many@example.test', 'm6') ->> 'ok', 'true');
select test.eq('and no email', pg_temp.sent('many@example.test'), 5::bigint);
select test.throws('and no link', $$ select pg_temp.finish('m6') $$, 'used or has expired');
select pg_temp.ask('caller' || n || '@example.test', 'k' || n, '{"link": "x", "rate_key": "one-caller"}') from generate_series(1, 10) n;
select test.throws('one caller asks ten times an hour', $$ select pg_temp.ask('caller11@example.test', 'k11', '{"link": "x", "rate_key": "one-caller"}') $$, 'few times');

select pg_temp.ask('gone@example.test', 'g1');
select public.server('client_delete', '{"email": "gone@example.test"}');
select test.throws('a deleted account takes its waiting link with it', $$ select pg_temp.finish('g1') $$, 'used or has expired');
select test.eq('nobody but the door reads the table', has_table_privilege('authenticated', 'app.client_login', 'select') or has_table_privilege('service_role', 'app.client_login', 'select'), false);
