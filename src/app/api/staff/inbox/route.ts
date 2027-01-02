import { inboxFor } from '@/server/inbox';
import { staff } from '@/server/session';

// The inbox of the staff portal (0233; kit inbox). Who is asking comes from the signed-in session, never from the request body.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
export async function POST(req: Request) {
  const me = await staff();
  if (!me || me.suspended) return Response.json({ ok: false, error: 'Sign in again.' }, { status: 401, headers: H });
  const raw = await req.text();
  let body: unknown = null;
  try { body = raw.length <= 90_000 ? JSON.parse(raw) : null; } catch { /* refused below */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return Response.json({ ok: false, error: 'request' }, { status: 400, headers: H });
  return Response.json(await inboxFor(me, body as Record<string, unknown>), { headers: H });
}
