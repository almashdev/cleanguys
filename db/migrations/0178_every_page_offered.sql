-- 0178 Every page is offered to search (almash REQ-134; owner, Dec 26: "offering every single page")
-- A service in place page (/services/<service>/<place>) asked for eight facts, a crew date and a distance before search could
-- list it. That gate is gone. The Admin switch for the family stays (seo_family_cg1_index, on).
create or replace function app.seo_passes(p_facts jsonb) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select app.setting_bool('seo_family_cg1_index', true) $$;
delete from app.settings where key in ('place_quality_gate', 'seo_min_facts');
update app.settings set label = 'Offer service in place pages to search' where key = 'seo_family_cg1_index';

update app.schema_marker set version = 178, applied_at = now();
