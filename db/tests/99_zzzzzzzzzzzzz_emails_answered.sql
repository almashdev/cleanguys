-- Every email a customer sends is answered like a form, and new leads are taken in a minute (REQ-142). The kit's own test covers the rules;
-- here: this business's own tables.
select test.suite('emails answered');
insert into public.cleanguys_jobs (id, job_number, customer_email, service_type, service_address, status, scheduled_date, quoted_amount_cad)
values (test.id('em:job'), 'CG-J-770011', 'cam@em-client.ca', 'window-cleaning', '{"line1": "1 Test Street"}', 'scheduled', current_date + 9, 200);
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Mia Mail', 'to', 'hello@site.example', 'subject', p_subject, 'body', p_words, 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.lead(p_id text) returns uuid language sql as $$ select lead_id from app.inbound_mail where message_id = p_id $$;
create function pg_temp.note(p_id text) returns text language sql as $$ select string_agg(n.body, ' ') from app.lead_note n where n.lead_id = pg_temp.lead(p_id) $$;
-- the work of the agent of this kind, for one lead. A lead is taken after one minute
create function pg_temp.taken(p_id text) returns boolean language sql as $$ select exists (select 1 from app._agent_work('sales') w where w.source = 'inbox' and split_part(w.ref, '@', 1) = 'lead:' || pg_temp.lead(p_id)) $$;

select test.eq('a stranger''s email is a new lead', pg_temp.mail('<em1>', 'new@em-mail.ca', 'A question', 'Do you work on Sundays?'), 'filed');
select test.eq('with their name, address and words', (select concat_ws('|', name, email, message, status, source) from app.lead where id = pg_temp.lead('<em1>')), 'Mia Mail|new@em-mail.ca|A question' || E'\n\n' || 'Do you work on Sundays?|new|email');
select test.ok('not taken in the first minute', not pg_temp.taken('<em1>'));
update app.lead set created_at = now() - interval '61 seconds' where id = pg_temp.lead('<em1>');
select test.ok('taken after it', pg_temp.taken('<em1>'));
select test.eq('the same email again changes nothing', pg_temp.mail('<em1>', 'new@em-mail.ca', 'A question', 'Do you work on Sundays?'), 'repeat');
update app.lead set status = 'contacted', last_contact_at = now() where id = pg_temp.lead('<em1>');
select pg_temp.mail('<em2>', 'new@em-mail.ca', 'Re: A question', 'And on Mondays?');
update app.lead set created_at = now() - interval '2 minutes' where id = pg_temp.lead('<em2>');
select test.ok('they write again after our answer: it is taken too', pg_temp.lead('<em2>') <> pg_temp.lead('<em1>') and pg_temp.taken('<em2>'));
select test.eq('a pitch gets no answer', pg_temp.mail('<em3>', 'sam@em-pitch.ca', 'SEO', 'First page of Google', '{"why": "pitch"}') || coalesce(pg_temp.lead('<em3>')::text, ''), 'set aside');
select test.eq('an email gives no consent to marketing', (select count(*) from app.contact_consent where email = 'new@em-mail.ca')::int, 0);
select pg_temp.mail('<em4>', 'cam@em-client.ca', 'Re: CG-J-770011', 'Can I change the time?');
select test.ok('a customer who names their own: the desk opens it', pg_temp.note('<em4>') like '%They name CG-J-770011. Open it first.');
select pg_temp.mail('<em5>', 'new@em-mail.ca', 'CG-J-770011', 'What was agreed?');
select test.ok('somebody else who names it is told nothing', pg_temp.note('<em5>') like '%tell them nothing about it%' and pg_temp.note('<em5>') not like '%Open it%');
select pg_temp.mail('<em6>', 'cam@em-client.ca', 'Hello', 'It is me');
select test.ok('without a number the desk sees which are theirs', pg_temp.note('<em6>') like '%Theirs: %CG-J-770011%');

-- two forms of one day (0204)
create function pg_temp.form(p_words text) returns uuid language sql as $$ select app.lead_upsert(jsonb_build_object('email', 'fay@em-form.ca', 'name', 'Fay Form', 'message', p_words), 'contact') $$;
create function pg_temp.words() returns text language sql as $$ select string_agg(message, ', ' order by message) from app.lead where email = 'fay@em-form.ca' $$;
select pg_temp.form('A windows');
select test.ok('the same form pressed twice is one lead', pg_temp.form('A windows') is not null and pg_temp.words() = 'A windows');
select pg_temp.form('B gutters'); select pg_temp.form('B gutters');
select test.eq('other words are a lead of their own, and the first stays as it was', pg_temp.words(), 'A windows, B gutters');
update app.lead set status = 'contacted', last_contact_at = now() where email = 'fay@em-form.ca';
select pg_temp.form('C decks');
select test.eq('and so is what they write after our answer', (select status from app.lead where email = 'fay@em-form.ca' and message = 'C decks'), 'new');
