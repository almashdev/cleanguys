import { chatClient, chatVisitor, fromClient } from '@/server/chat';
import { clientEmail } from '@/server/client';
import { rateHit, rateKey } from '@/server/request';

// Live chat, visitor side. Same-origin only (the proxy refuses cross-site writes). A limit per address keeps a script from
// filling the inbox; polling is cheap and has its own higher limit.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; } catch { return Response.json({ ok: false, error: 'request' }, { status: 400 }); }
  const key = await rateKey(req.headers);
  const heavy = body.action === 'send' || body.action === 'open' || body.action === 'contact';
  if (!(await rateHit(heavy ? 'chat_send' : 'chat_poll', key, heavy ? 20 : 120, '1 minute'))) return Response.json({ ok: false, error: 'slow_down' }, { status: 429 });
  return Response.json(await chatVisitor(fromClient(body ?? {}, body?.action === 'open' ? await chatClient(await clientEmail().catch(() => null)) : null), req.headers), { headers: { 'cache-control': 'no-store' } });
}
