import { robotsTxt } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { partnerSite } from '@/server/partner';

export const dynamic = 'force-dynamic';
// A partner site's own robots file: its private client pages closed, its own sitemap listed.
export async function GET() {
  const s = await partnerSite();
  if (!s) return new Response('Not found', { status: 404 });
  return new Response(robotsTxt({ origin: s.origin, sitemaps: ['/sitemap.xml'], privatePaths: ['/q/', '/sign/', '/pay/', '/invoice/', '/api/'], closed: env.appEnv === 'staging' }),
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
