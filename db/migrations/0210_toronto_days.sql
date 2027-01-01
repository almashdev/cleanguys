-- "Today" is the day in Toronto, where the work is (REQ-120). The database runs on world time, so from 7 or 8 in the evening current_date
-- was tomorrow: a crew visit of today left its page, a To do was due tomorrow and a notice that goes once a day could go twice.
-- Every function of ours that asks for the day, and the one column that does, in one step.
do $$
declare r record; v_day constant text := $q$((now() at time zone 'America/Toronto')::date)$q$;
begin
  for r in select pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'internal_api', 'public') and p.prokind = 'f' and pg_get_functiondef(p.oid) ~* '\mcurrent_date\M|\mnow\(\)::date'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute regexp_replace(r.def, '\mcurrent_date\M|\mnow\(\)::date', v_day, 'gi');
  end loop;
end $$;
alter table app.legal_text alter column effective_on set default ((now() at time zone 'America/Toronto')::date);

update app.schema_marker set version = 210, applied_at = now();
