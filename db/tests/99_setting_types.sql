select test.suite('99 a setting keeps its type');
-- 0132: the Settings page sends text; a list stays a list, a table stays a table, or the save is refused in plain words
create function pg_temp.put(p_key text, p_value jsonb) returns text language sql as $$ select app.setting_set(jsonb_build_object('key', p_key, 'value', p_value)) ->> 'value' $$;
create temp table was as select key, value from app.settings;
update app.settings set value = '["wheel"]' where key = 'game_kinds';   -- 15_games leaves it as the one line the old page stored
select test.eq('tip choices typed as text are saved as a list', pg_temp.put('tip_choices', '"12, 18,25"'), '[12, 18, 25]');
select test.eq('and the tip page reads them', (select string_agg(x, ',') from app.settings, jsonb_array_elements_text(value) x where key = 'tip_choices'), '12,18,25');
select test.eq('one number is a list of one', pg_temp.put('balance_chase_days', '7'), '[7]');
select test.eq('the text the old page showed works too', pg_temp.put('balance_chase_days', '"1,7,14"'), '[1, 7, 14]');
select test.eq('a list is taken as it is', pg_temp.put('balance_chase_days', '[1, 7]'), '[1, 7]');
select test.throws('words in a list of numbers are refused', $$select pg_temp.put('tip_choices', '"ten, 20"')$$, 'whole numbers with commas');
select test.throws('an empty list is refused', $$select pg_temp.put('tip_choices', '""')$$, 'whole numbers with commas');
select test.eq('a list of names', pg_temp.put('game_kinds', '"wheel, dice"'), '["wheel", "dice"]');
select test.eq('a table saved from its text stays a table', pg_temp.put('sched_default_hours', to_jsonb('{"1": ["09:00", "17:00"]}'::text)), '{"1": ["09:00", "17:00"]}');
select test.throws('the old page''s [object Object] is refused', $$select pg_temp.put('sched_default_hours', '"[object Object]"')$$, 'Keep the brackets');
select test.throws('hours that end before they start are refused', $$select pg_temp.put('sched_default_hours', '{"1": ["17:00", "09:00"]}')$$, 'same form');
select test.throws('the checklists keep their default', $$select pg_temp.put('sub_checklists', '{"snow-removal": ["Salt"]}')$$, 'default');
select test.throws('the Pro price has a lowest value', $$select pg_temp.put('wl_domain_price_cents', '15')$$, '100 or more');
select test.eq('a text setting stays as typed', pg_temp.put('mailing_address', '"1 Test St, Oakville"'), '1 Test St, Oakville');
select test.eq('every list setting is a list', (select string_agg(key, ', ') from app.settings where key in ('tip_choices', 'balance_chase_days', 'academy_nudge_days', 'dispute_warn_days', 'game_kinds') and jsonb_typeof(value) <> 'array'), null::text);
update app.settings s set value = w.value from was w where w.key = s.key and w.value <> s.value;
