import { server } from '@/lib/db';

// One-click unsubscribe (RFC 8058): mail apps POST here with no page; a person who opens the link lands on the page.
async function run(req: Request): Promise<boolean> {
  const t = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f-]{36}$/.test(t)) return false;
  try { return (await server<{ ok: boolean }>('unsubscribe', { token: t })).ok; } catch { return false; }
}
export async function POST(req: Request) {
  const ok = await run(req);
  return new Response(ok ? 'Unsubscribed.' : 'That link is not valid.', { status: ok ? 200 : 400, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
export async function GET(req: Request) {
  const ok = await run(req);
  return new Response(null, { status: 303, headers: { location: `/unsubscribe?done=${ok ? '1' : '0'}`, 'cache-control': 'no-store' } });
}
