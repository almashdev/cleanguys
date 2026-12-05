import { sitemapIndex } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { gridBase } from '@/server/grid';
import { coreFiles } from '@/lib/seo/grid';
import { guarded } from '@/lib/sitemap-guard';

// almash REQ-071: the index of the grid sitemaps: place hubs, use-case and pair pages, then the core files of 50,000 addresses.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  const { services, areas } = await gridBase();
  const files = [{ path: '/sitemaps/hubs.xml' }, { path: '/sitemaps/uses.xml' }, { path: '/sitemaps/versus.xml' }, ...Array.from({ length: coreFiles(services, areas) }, (_, i) => ({ path: `/sitemaps/core-${i + 1}.xml` }))];
  return new Response(sitemapIndex(env.siteOrigin, files), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap-grid.xml');
