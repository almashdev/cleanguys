import { server } from '@/lib/db';
import { staff } from '@/server/session';

// Live updates by polling: a portal screen sends the topics it shows and gets their versions; it refetches on a change.
export async function GET(req: Request) {
  if (!(await staff())) return Response.json({ error: 'Sign in first.' }, { status: 401 });
  const topics = (new URL(req.url).searchParams.get('topics') ?? '').split(',').filter((t) => /^[a-z_]{2,30}$/.test(t)).slice(0, 12);
  return Response.json(await server('live_poll', { topics }), { headers: { 'cache-control': 'no-store' } });
}
