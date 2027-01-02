-- The text of each agreement (0261): an Admin writes, reads it filled in, publishes. Signed copies never change.
select test.suite('99 agreement texts');
select public.server('staff_sync', jsonb_build_object('staff_id', test.id('staff:at' || k), 'email', 'at' || k || '@example.test', 'name', n, 'role', r)) is not null
  from (values ('a', 'Ana Admin', 'admin'), ('b', 'Ben Admin', 'admin'), ('d', 'Deb Dispatch', 'dispatch'), ('f', 'Fay Finance', 'finance'), ('s', 'Sid Sales', 'sales')) x(k, n, r);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select public.door(test.id('staff:at' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.seen(p_kind text) returns text language sql as $$ select pg_temp.d('a', 'admin_read', 'agreements', jsonb_build_object('kind', p_kind)) #>> '{one,draft,seen}' $$;

select test.throws(r || ' does not read them', format('select pg_temp.d(%L, ''admin_read'', ''agreements'')', k), 'administrators') from (values ('d', 'Dispatch'), ('f', 'Finance'), ('s', 'Sales')) x(k, r);
select test.throws('Dispatch does not write one', $$select pg_temp.d('d', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":"New","body":"A text that is long enough."}')$$, 'administrators');
select test.eq('every field the texts name today is in the list', (select count(*) from app.agreement_version v where app.agreement_problem(v.kind, v.body) is not null), 0::bigint);
select test.eq('every agreement people can sign has its page', (select string_agg(distinct kind, ',') from app.agreement_version where kind not in (select kind from app.agreement_kind)), null);

-- a copy that is signed on today's text
select version as v0 from app.agreement_version where kind = 'service_agreement' order by version desc limit 1 \gset
select public.server('kit_sign_request_create', jsonb_build_object('p', jsonb_build_object('token_sha256', repeat('e', 64), 'kind', 'service_agreement', 'subject', 'quote:AT-1', 'signer_name', 'Dana Sample', 'content_sha256', repeat('b', 64), 'fields', '{"total":"$1.00"}'::jsonb))) #>> '{}' as req \gset
update app.sign_request set status = 'signed' where id = :'req';
create temp table was as select a.version, a.body_sha256, a.body, q.content_sha256, q.fields from app.sign_request q join app.agreement_version a on a.id = q.agreement_version_id where q.id = :'req';

-- wrong input, in plain words
select test.throws('an unknown field', $$select pg_temp.d('a', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":"New","body":"A text that names {{clinet_name}} wrong."}')$$, 'no field called "clinet_name"');
select test.throws('a field of another agreement', $$select pg_temp.d('a', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":"New","body":"A text that names {{hold_days}} here."}')$$, 'no field called');
select test.throws('a field that is not closed', $$select pg_temp.d('a', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":"New","body":"A text that names {{total and stops."}')$$, 'not closed');
select test.throws('no title', $$select pg_temp.d('a', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":" ","body":"A text that is long enough."}')$$, 'Write the title');
select test.throws('no text', $$select pg_temp.d('a', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":"New","body":"  "}')$$, 'Write the text');
select test.throws('an agreement that does not exist', $$select pg_temp.d('a', 'admin_do', 'agreement_draft_save', '{"kind":"other","title":"New","body":"A text that is long enough."}')$$, 'not found');
select test.throws('nothing to publish', $$select pg_temp.d('a', 'admin_do', 'agreement_publish', '{"kind":"service_agreement","read":true}')$$, 'Save your text first');

-- word for word: two spaces, a dash, quotes and a last empty line stay
select pg_temp.d('a', 'admin_do', 'agreement_draft_save', jsonb_build_object('kind', 'service_agreement', 'title', 'Service Agreement', 'body', E'## The work\r\nFor {{client_name}}:  "as is" - {{total}}.\r\n\r\n')) is not null;
select test.eq('kept word for word', (select body from app.agreement_draft where kind = 'service_agreement'), E'## The work\nFor {{client_name}}:  "as is" - {{total}}.\n\n');
select test.eq('a draft is not what people sign', (select max(version) from app.agreement_version where kind = 'service_agreement')::text, :'v0');
select test.throws('another Admin does not write over it unseen', $$select pg_temp.d('b', 'admin_do', 'agreement_draft_save', '{"kind":"service_agreement","title":"Mine","body":"A text that is long enough."}')$$, 'Ana Admin saved this draft');
select test.throws('read it first', format('select pg_temp.d(''a'', ''admin_do'', ''agreement_publish'', %L)', jsonb_build_object('kind', 'service_agreement', 'seen', pg_temp.seen('service_agreement'))), 'Tick that you read');
select pg_temp.seen('service_agreement') as old_seen \gset
select pg_temp.d('a', 'admin_do', 'agreement_draft_save', jsonb_build_object('kind', 'service_agreement', 'title', 'Service Agreement', 'body', E'## The work\nFor {{client_name}}:  "as is" - {{total}}.\n\n')) is not null;
select test.throws('a draft that changed after it was read', format('select pg_temp.d(''a'', ''admin_do'', ''agreement_publish'', %L)', jsonb_build_object('kind', 'service_agreement', 'read', true, 'seen', :'old_seen')), 'changed after you opened');
select pg_temp.d('a', 'admin_do', 'agreement_publish', jsonb_build_object('kind', 'service_agreement', 'read', true, 'seen', pg_temp.seen('service_agreement'))) is not null;
select test.eq('published as the next version, the same words, by name', (select (version - :'v0'::integer) || body || (select name from app.staff where id = published_by) from app.agreement_version where kind = 'service_agreement' order by version desc limit 1), E'1## The work\nFor {{client_name}}:  "as is" - {{total}}.\n\nAna Admin');
select test.eq('the draft is gone', (select count(*) from app.agreement_draft where kind = 'service_agreement'), 0::bigint);
select test.eq('the signed copy is the same to the letter', (select count(*) from app.sign_request q join app.agreement_version a on a.id = q.agreement_version_id join was w on w.version = a.version and w.body_sha256 = a.body_sha256 and w.body = a.body and w.content_sha256 = q.content_sha256 and w.fields = q.fields where q.id = :'req'), 1::bigint);
select test.throws('a version is never changed', format('update app.agreement_version set body = ''other'' where kind = ''service_agreement'' and version = %s', :'v0'), 'published agreement');
select test.throws('the same text again is no new version', $q$do $x$ begin
  perform pg_temp.d('a', 'admin_do', 'agreement_draft_save', jsonb_build_object('kind', 'service_agreement', 'title', 'Service Agreement', 'body', E'## The work\nFor {{client_name}}:  "as is" - {{total}}.\n\n'));
  perform pg_temp.d('a', 'admin_do', 'agreement_publish', jsonb_build_object('kind', 'service_agreement', 'read', true, 'seen', pg_temp.seen('service_agreement'))); end $x$$q$, 'people sign already');
select test.eq('the page shows each version with its signed copies', (select string_agg((v ->> 'version') || ':' || (v ->> 'signed'), ',' order by (v ->> 'version')::integer desc) from jsonb_array_elements(pg_temp.d('a', 'admin_read', 'agreements', '{"kind":"service_agreement"}') #> '{one,versions}') with ordinality x(v, n) where n = 1), (:'v0'::integer + 1) || ':0');
