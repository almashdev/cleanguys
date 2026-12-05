import { robotsTxt } from '@almash/kit/seo';
import { env } from '@/lib/env';
import { PRIVATE_PATHS } from '@/lib/site';

export const dynamic = 'force-dynamic';
// Private trees closed for everyone, the sitemap listed. Staging (any APP_ENV but production) is closed entirely.
export function GET() {
  const closed = env.appEnv === 'staging';
  return new Response(robotsTxt({ origin: env.siteOrigin, sitemaps: ['/sitemap.xml', '/sitemap-grid.xml'], privatePaths: [...PRIVATE_PATHS], closed }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
