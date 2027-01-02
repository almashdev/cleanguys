-- 0255 Address suggestions from our own copy of the open address file.
set timezone to 'America/Toronto';
select test.suite('address suggestions');
insert into app.ca_address (province, num, street, city, postal, unit) values ('ON', '12', 'Heron Street', 'Oakville', 'L6J 1A1', null), ('ON', '12', 'Heron Street', 'Oakville', 'L6J 1A1', '2'), ('ON', '12', 'Heron Court', 'Ajax', null, null), ('ON', '120', 'Heron Street', 'Oakville', null, null), ('ON', '12', 'Plover Avenue', 'Oakville', null, null);
create function pg_temp.q(p text, k text default 'v1') returns text language sql as $$
  select coalesce((select string_agg(concat_ws('|', i ->> 'line', i ->> 'city', i ->> 'postal'), ', ' order by o) from jsonb_array_elements(public.server('address_suggest', jsonb_build_object('q', p, 'rate_key', k)) -> 'items') with ordinality x(i, o)), '') $$;
select test.eq('a number and the start of the street', pg_temp.q('12 her'), '12 Heron Court|Ajax, 12 Heron Street|Oakville|L6J 1A1');
select test.eq('short words and capitals are the same street', pg_temp.q('12 HERON ST'), '12 Heron Street|Oakville|L6J 1A1');
select test.eq('the town narrows it', pg_temp.q('12 heron st, oak'), '12 Heron Street|Oakville|L6J 1A1');
select test.eq('no number, no suggestion', pg_temp.q('heron'), '');
select test.eq('signs of a search pattern are no pattern', pg_temp.q('12 %') || pg_temp.q('12 _eron'), '');
select test.eq('nothing at all', pg_temp.q('') || pg_temp.q(null), '');
update app.settings set value = '2' where key = 'address_suggest_per_hour';
select pg_temp.q('12 her', 'v2'), pg_temp.q('12 her', 'v2');
select test.eq('over the limit of an hour: an empty list that says so, never an error', public.server('address_suggest', '{"q":"12 her","rate_key":"v2"}'), '{"items":[],"limited":true}'::jsonb);
select test.eq('another visitor goes on', pg_temp.q('12 plo', 'v3'), '12 Plover Avenue|Oakville');
update app.settings set value = '0' where key = 'address_suggest_per_hour';
select test.eq('0 turns it off', pg_temp.q('12 her', 'v4'), '');
update app.settings set value = '300' where key = 'address_suggest_per_hour';
select test.eq('no browser role reads the table', (select count(*) from unnest(array['anon', 'authenticated']) r where has_table_privilege(r, 'app.ca_address', 'select')), 0::bigint);
