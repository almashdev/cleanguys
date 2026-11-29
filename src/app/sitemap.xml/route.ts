import { chunk, sitemapIndex, urlset } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { sitemapUrls } from '@/server/sitemap';
import { guarded } from '@/lib/sitemap-guard';

export const dynamic = 'force-dynamic';
// One file while the site is small; an index of 25,000-URL files (all at the root) once the gated set grows.
const FILE = 25_000;
export const GET = (req: Request) => guarded(async () => {
  const urls = await sitemapUrls();
  const n = Number(new URL(req.url).searchParams.get('file') ?? '0');
  const files = chunk(urls, FILE);
  const xml = files.length <= 1 ? urlset(env.siteOrigin, urls) : n >= 1 && n <= files.length ? urlset(env.siteOrigin, files[n - 1]!) : sitemapIndex(env.siteOrigin, files.map((_, i) => ({ path: `/sitemap.xml?file=${i + 1}` })));
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
