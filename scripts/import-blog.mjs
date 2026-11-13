#!/usr/bin/env node
// One-time import of the blog posts the old site read from the Almash feed, so this app serves them from its own
// database. Run at cutover:  DATABASE_URL=... node scripts/import-blog.mjs [feed-url]
// Each post is cleaned first: scripts, styles, frames, event attributes and javascript: links are removed, h1 becomes
// h2 (the page has its own h1), long dashes become commas. Running it again updates posts by slug.
import postgres from 'postgres';

export function cleanHtml(html) {
  return String(html ?? '')
    .replace(/<(script|style|iframe|object|embed|form)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|link|meta)\b[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/<(\/?)h1\b/gi, '<$1h2')
    .replace(/\s[\u2014\u2013]\s/g, ', ').replace(/[\u2014\u2013]/g, ', ');
}
const slugOf = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 119);

if (import.meta.url === `file://${process.argv[1]}`) {
  const feed = process.argv[2] ?? 'https://almash.ca/api/blogs?source=cleanguys';
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set'); process.exit(2); }
  const res = await fetch(feed, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) { console.error(`feed answered ${res.status}`); process.exit(1); }
  const data = await res.json();
  const list = Array.isArray(data) ? data : (data.posts ?? data.data ?? []);
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
  let n = 0;
  for (const p of list) {
    const slug = slugOf(p.slug || p.title);
    const body = cleanHtml(p.content_html);
    if (!slug || body.length < 20) continue;
    await sql.unsafe('select public.server($1, $2::text::jsonb)', ['blog_upsert', JSON.stringify({ slug, title: String(p.title).replace(/[\u2014\u2013]/g, ','), excerpt: cleanHtml(p.excerpt ?? p.meta_description ?? '').replace(/<[^>]+>/g, '').slice(0, 300),
      body_html: body, cover_url: p.featured_image_url ?? p.og_image ?? '', published_at: p.published_at, source_id: String(p.id ?? slug) })]);
    n++;
  }
  await sql.end();
  console.log(`imported ${n} of ${list.length} posts`);
}
