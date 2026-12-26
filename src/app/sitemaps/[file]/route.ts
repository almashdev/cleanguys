import { fileResponse, sitemapLane } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { gridBase } from '@/server/grid';
import { gridParts } from '@/lib/seo/grid';
import { guarded } from '@/lib/sitemap-guard';

// One file of the grid, worked out from its number (almash REQ-134).
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const { file } = await params; const { services, areas } = await gridBase();
  return sitemapLane(() => fileResponse(env.siteOrigin, gridParts(services, areas), file));
}, '/sitemaps');
