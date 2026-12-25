import { server } from '@/lib/db';

// The host router (almash-hosts) asks every business this before a certificate is made and to know whose site a host is: only the
// host of a live partner site gets a yes. A database that does not answer is 503, never a no: the router then keeps the last
// answer instead of taking a live site down. Reached on the private network only (the proxy answers 404 to anything that came
// through Cloudflare).
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const domain = (new URL(req.url).searchParams.get('domain') ?? '').toLowerCase();
  if (!/^[a-z0-9.-]{3,253}$/.test(domain)) return new Response('no', { status: 404 });
  let ok: boolean;
  try { ok = (await server<{ ok: boolean }>('wl_tls_allowed', { host: domain })).ok; }
  catch { return new Response('unavailable', { status: 503, headers: { 'cache-control': 'no-store', 'retry-after': '10' } }); }
  return new Response(ok ? 'ok' : 'no', { status: ok ? 200 : 404, headers: { 'cache-control': 'no-store' } });
}
