import { timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import { runTick } from '@/server/tick';

export const dynamic = 'force-dynamic';
// Called every minute by the server's scheduler with the shared secret. Fails closed: no secret set, no run.
export async function POST(req: Request) {
  const want = env.tickSecret;
  const got = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!want || want.length < 16 || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return new Response('Not found', { status: 404 });
  const results = await runTick();
  return Response.json({ ok: results.every((r) => r.ok), ran: results.map((r) => ({ name: r.name, ok: r.ok, ms: r.ms })) }, { headers: { 'cache-control': 'no-store' } });
}
