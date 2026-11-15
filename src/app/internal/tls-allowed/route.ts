import { server } from '@/lib/db';

// Caddy asks this before it gets a certificate for a host name (on-demand TLS): only the host of a live partner site
// gets one. Reached on the private network only (the proxy answers 404 to anything that came through Cloudflare).
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const domain = (new URL(req.url).searchParams.get('domain') ?? '').toLowerCase();
  if (!/^[a-z0-9.-]{3,253}$/.test(domain)) return new Response('no', { status: 404 });
  const ok = await server<{ ok: boolean }>('wl_tls_allowed', { host: domain }).then((r) => r.ok).catch(() => false);
  return new Response(ok ? 'ok' : 'no', { status: ok ? 200 : 404 });
}
