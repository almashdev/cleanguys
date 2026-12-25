-- 0135 Every service on every place page (almash REQ-012). Leaf and spring cleanup have pages of their own, but the catalogue
-- still said they had none, so no place page linked to them, and a place page showed four other services at most. The public
-- contact address becomes the desk address; an address an Admin chose, and the e-Transfer address, stay as they are.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update app.service set has_page = true where slug in ('leaf-cleanup', 'spring-cleanup') and not has_page;
select pg_temp.patch_fn('app.seo_page(jsonb)'::regprocedure, 'x.slug <> s.slug order by x.sort limit 4) r', 'x.slug <> s.slug order by x.sort) r');
update app.settings set value = '"hello@cleanguys.ca"' where key in ('support_email', 'email_reply_to') and value = '"book@cleanguys.ca"';

update app.schema_marker set version = 135, applied_at = now();
