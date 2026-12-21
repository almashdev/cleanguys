-- 0092: cookie jar game (almash REQ-111 = CarmaCars REQ-1250, kit 0.45). A twelfth prize game: guess how many cookies
-- are in the jar. The prize is still drawn by the database; the jar is for show. game_kinds_on() knows the name and the
-- game_kinds setting gains it (a list, or the one-line form typed in Settings). An Admin removes it there to turn it off.
-- Backward compatible: the old image ignores a game name it has no file for.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.game_kinds_on()'::regprocedure, $o$'drop', 'mystery')$o$, $n$'drop', 'mystery', 'jar')$n$);
update app.settings set value = case
    when jsonb_typeof(value) = 'array' then value || '"jar"'::jsonb
    else to_jsonb(btrim(value #>> '{}') || ', jar') end
  where key = 'game_kinds' and value::text not like '%jar%';
update app.settings set hint = 'Any of: wheel, scratch, blackjack, cups, plinko, pack, coin, dice, slots, drop, mystery, jar.' where key = 'game_kinds' and hint like 'Any of:%';

update app.schema_marker set version = 92, applied_at = now();
