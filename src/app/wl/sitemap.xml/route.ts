import { urlset } from '@almash/kit/seo';
import { partnerSite } from '@/server/partner';
import { guarded } from '@/lib/sitemap-guard';

export const dynamic = 'force-dynamic';
// A partner site's pages: home, the quote form, each service it sells, privacy. Its own origin only.
export const GET = () => guarded(async () => {
  const s = await partnerSite();
  if (!s) return new Response('Not found', { status: 404 });
  const urls = [{ path: '/' }, { path: '/quote' }, ...s.services.map((v) => ({ path: `/services/${v.slug}` })), { path: '/privacy' }];
  return new Response(urlset(s.origin, urls), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/wl/sitemap.xml');
