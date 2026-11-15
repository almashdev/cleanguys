import { documents } from '@/integrations/esign';
import { partnerSite } from '@/server/partner';

export const dynamic = 'force-dynamic';
// A partner site's logo (its own upload), or its first letter on its colour when it has none. Its icon too.
export async function GET() {
  const s = await partnerSite();
  if (!s) return new Response('Not found', { status: 404 });
  if (s.logo_key) {
    const f = await documents().get(s.logo_key).catch(() => null);
    if (f) return new Response(new Blob([f.body as BlobPart], { type: f.contentType }), { headers: { 'content-type': f.contentType, 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff' } });
  }
  const letter = (s.brand_name.match(/[A-Za-z0-9]/)?.[0] ?? 'S').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${s.color}"/><text x="32" y="44" font-family="Arial, sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="#ffffff">${letter}</text></svg>`;
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' } });
}
