import { mayChat } from '@/features/staff/menu';
import { chatStaff } from '@/server/chat';
import { staff } from '@/server/session';

// Live chat, staff side. Who is asking comes from the signed-in session, never from the request body.
export async function POST(req: Request) {
  const me = await staff();
  if (!me || me.suspended) return Response.json({ ok: false, error: 'Sign in first.' }, { status: 401 });
  if (!mayChat(me.role)) return Response.json({ ok: false, error: 'Your role does not include this.' }, { status: 403 });
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; } catch { return Response.json({ ok: false, error: 'request' }, { status: 400 }); }
  return Response.json(await chatStaff(me.id, body ?? {}), { headers: { 'cache-control': 'no-store' } });
}
