import { urlset } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { gridBase } from '@/server/grid';
import { CORE_FILE, casePaths, coreCount, corePlaces, coreUrl, versusPairs } from '@/lib/seo/grid';
import { guarded } from '@/lib/sitemap-guard';

// almash REQ-071: one file of the grid, decoded from its number (place-major, 50,000 addresses a file).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-05';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  const { services, areas } = await gridBase();
  if (name === 'hubs.xml') return new Response(urlset(env.siteOrigin, corePlaces(areas).map((p) => ({ path: `/in/${p.slug}`, lastmod: EPOCH }))), { headers });
  if (name === 'uses.xml') return new Response(urlset(env.siteOrigin, casePaths(services).map((path) => ({ path, lastmod: EPOCH }))), { headers });
  if (name === 'versus.xml') return new Response(urlset(env.siteOrigin, versusPairs(services).map(([a, b]) => ({ path: `/versus/${a}/${b}`, lastmod: EPOCH }))), { headers });
  const m = /^core-(\d{1,6})\.xml$/.exec(name); const n = m ? Number(m[1]) : 0;
  if (!n || (n - 1) * CORE_FILE >= coreCount(services, areas)) return new Response('Not found', { status: 404 });
  const from = (n - 1) * CORE_FILE; const to = Math.min(from + CORE_FILE, coreCount(services, areas));
  return new Response(urlset(env.siteOrigin, Array.from({ length: to - from }, (_, i) => ({ path: coreUrl(services, areas, from + i), lastmod: EPOCH }))), { headers });
}, '/sitemaps');
