import { pageField } from '@almash/kit/track';
import { server } from '@/lib/db';
import { createClient } from '@/lib/supabase/server';
import { rateKey } from '@/server/request';
import { staff } from '@/server/session';

// Prize games (migration 0024): the browser's settings (GET), and start, reveal and claim (POST). Same-origin only
// (the proxy refuses cross-site writes). The server says who is signed in; the database draws the prize, checks
// everything again, makes the code, the lead and the To-do, and queues the email in the CleanGuys brand.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{64}$/;
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);

export async function GET() {
  try { return Response.json(await server('game_cfg'), { headers: H }); }
  catch { return Response.json({ on: false }, { status: 503, headers: H }); }
}

/** A client signed in to the portal, or a staff member: no game on the site for them. */
async function signedIn(): Promise<boolean> {
  if (await staff().catch(() => null)) return true;
  try { const { data } = await (await createClient()).auth.getUser(); return !!data.user; } catch { return false; }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return Response.json({ ok: false, reason: 'bad request' }, { status: 400, headers: H });
  try {
    if (b.action === 'start') {
      const q = (b.p && typeof b.p === 'object' ? b.p : {}) as Record<string, unknown>;
      if (typeof q.vid !== 'string' || !UUID.test(q.vid)) return Response.json({ ok: false, reason: 'bad ids' }, { status: 400, headers: H });
      const seen = Array.isArray(q.seen) ? q.seen.filter((x): x is string => typeof x === 'string' && /^[a-z]{3,12}$/.test(x)).slice(0, 11) : [];
      const tok = (k: string) => (typeof q[k] === 'string' && TOKEN.test(q[k] as string) ? { [k]: q[k] } : {});
      const p = { vid: q.vid, sid: typeof q.sid === 'string' && UUID.test(q.sid) ? q.sid : undefined, device: str(q.device, 10), path: pageField(q.path), seen,
        signed_in: await signedIn(), ...tok('again_of'), ...tok('replay_of') };
      return Response.json(await server('game_start', p), { headers: H });
    }
    if (typeof b.token !== 'string' || !TOKEN.test(b.token)) return Response.json({ ok: false, error: 'not_found', message: 'This game has ended. Reload the page.' }, { status: 400, headers: H });
    if (b.action === 'reveal') return Response.json(await server('game_reveal', { token: b.token }), { headers: H });
    const p = { token: b.token, first_name: str(b.first_name, 80), email: str(b.email, 200), phone: str(b.phone, 40), marketing: b.marketing === true, rate_key: await rateKey(req.headers) };
    return Response.json(await server('game_claim', p), { headers: H });
  } catch {
    return Response.json({ ok: false, reason: 'unavailable', error: 'unavailable', message: 'We could not send the code. Please try again.' }, { status: 500, headers: H });
  }
}
