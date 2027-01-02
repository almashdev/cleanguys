import { answerAsk } from '@/features/staff/answering';
import { door } from '@/lib/db';
import { staff } from '@/server/session';

// Who writes an answer now (0250). The database says what this person may see; a refusal tells nothing.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
export async function POST(req: Request) {
  const me = await staff();
  if (!me || me.suspended) return Response.json({ by: null }, { status: 401, headers: H });
  const raw = await req.text();
  let p: ReturnType<typeof answerAsk> = null;
  try { p = raw.length <= 2000 ? answerAsk(JSON.parse(raw)) : null; } catch { /* refused below */ }
  if (!p) return Response.json({ by: null }, { status: 400, headers: H });
  try { return Response.json(await door<{ by: string | null }>(me, 'staff_do', 'answering', p), { headers: H }); } catch { return Response.json({ by: null }, { headers: H }); }
}
