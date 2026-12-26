import { indexResponse, sitemapLane } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { gridBase } from '@/server/grid';
import { gridParts } from '@/lib/seo/grid';
import { guarded } from '@/lib/sitemap-guard';

// Every page of the grid (almash REQ-134) as files of 50,000 addresses, the strongest first. At most two files are made at once.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  const { services, areas } = await gridBase();
  return sitemapLane(() => indexResponse(env.siteOrigin, gridParts(services, areas)));
}, '/sitemap-grid.xml');
