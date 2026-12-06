-- 0073 The quiet blog at /notes (kit 0.13 blog module, sql/blog.sql.tmpl as it is, changed for CleanGuys below). REQ-085.
-- Posts are public text, read through the server entry like every other site read: three app functions behind public.server,
-- no table grant, no policy, nothing for the browser roles. Starting posts come from src/features/notes/seeds.ts on the tick.
-- Changed for CleanGuys: names note_post / note_list / note_get / note_save (the imported app.blog_post is the old public blog and stays),
-- functions take and return one jsonb like the rest of this app, and they are reached only through public.server.

create table app.note_post (
  slug         text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title        text not null check (length(title) between 10 and 120),
  description  text not null check (length(description) between 40 and 200),
  body_md      text not null check (length(body_md) between 1000 and 20000),
  topic_id     text not null,
  persona_id   text not null,
  tags         text[] not null default '{}',
  status       text not null default 'draft' check (status in ('draft', 'published')),
  links        text[] not null default '{}',
  source       text not null check (source in ('seed', 'pipeline')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (status = 'draft' or published_at is not null)
);
create index note_post_published on app.note_post (published_at desc) where status = 'published';
alter table app.note_post enable row level security;
revoke all on app.note_post from public, anon, authenticated, service_role;
comment on table app.note_post is 'REQ-085: the quiet blog at /notes. Written by app.note_save only.';

-- every post (the website filters by status; a draft is an unpublished post)
create function app.note_list(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.published_at desc nulls last, n.slug), '[]'::jsonb) from app.note_post n $$;
create function app.note_get(p jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select to_jsonb(n) from app.note_post n where n.slug = p ->> 'slug' $$;
create function app.note_save(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  insert into app.note_post as b (slug, title, description, body_md, topic_id, persona_id, tags, status, links, source, published_at)
  values (p ->> 'slug', p ->> 'title', p ->> 'description', p ->> 'body_md', p ->> 'topic_id', p ->> 'persona_id',
          coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'tags', '[]'::jsonb))), '{}'),
          coalesce(p ->> 'status', 'draft'),
          coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'links', '[]'::jsonb))), '{}'),
          p ->> 'source', (p ->> 'published_at')::timestamptz)
  on conflict (slug) do update set title = excluded.title, description = excluded.description, body_md = excluded.body_md, tags = excluded.tags,
    status = excluded.status, links = excluded.links, published_at = coalesce(b.published_at, excluded.published_at), updated_at = now();
  return jsonb_build_object('slug', p ->> 'slug');
end $$;
revoke all on function app.note_list(jsonb), app.note_get(jsonb), app.note_save(jsonb) from public, anon, authenticated, service_role;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('public.server(text, jsonb)'::regprocedure, $old$    when 'cancel_policy' then return app.cancel_policy();$old$,
  $new$    when 'cancel_policy' then return app.cancel_policy();
    when 'note_list' then return app.note_list(p);
    when 'note_get' then return app.note_get(p);
    when 'note_save' then return app.note_save(p);$new$);

update app.schema_marker set version = 73, applied_at = now();
