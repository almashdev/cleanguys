import { VOICE_DAILY_CAP, appVoice } from '@almash/kit/dictation';
import { Refusal, server } from '@/lib/db';
import { clientOf } from '@/lib/supabase/token';
import { rateKeyOf } from '@/server/request';
import { tokenHash } from '@/server/sub';
import { uploadCompany } from '@/server/uploads';
import { bearerToken, type MobileRoute } from '../contract';
import type { MobileModule } from '../respond';
import { staffSession } from './staff';

// Speak instead of typing and Fill by voice in the app (REQ-112): a clip becomes words and is thrown away. For a client, a
// crew company and staff, each by the app's own sign-in; investors write nothing long.
const CLIENT_CLIPS = 20;
const ROUTES = [
  { method: 'GET', path: '/voice', auth: 'module', perMinute: 30, what: 'Client, crew and staff: is voice on' },
  { method: 'POST', path: '/voice', auth: 'module', perMinute: 10, what: 'Client, crew and staff: a voice clip to its words', form: true }
] as const satisfies readonly MobileRoute[];

/** Who speaks and how many clips a day, or null when the sign-in is not good. */
async function speaker(req: Request): Promise<{ id: string; clips: number } | null> {
  const auth = req.headers.get('authorization');
  const jwt = bearerToken(auth, 'client');
  if (jwt) { const email = await clientOf(jwt); const id = email ? await rateKeyOf(email) : null; return id ? { id, clips: CLIENT_CLIPS } : null; }
  const key = bearerToken(auth, 'crew');
  if (!key) return null;
  const me = await staffSession(req);
  if (me) return me.suspended ? null : { id: me.id, clips: VOICE_DAILY_CAP };
  try { return { id: await uploadCompany({ session: tokenHash(key) }), clips: VOICE_DAILY_CAP }; }
  catch (e) { if (e instanceof Refusal) return null; throw e; }
}
export const mobileModule: MobileModule = {
  routes: ROUTES,
  async handle({ req, route, body }) {
    const me = await speaker(req);
    // the form was read already, up to its cap
    const form = new FormData();
    if (route.method === 'POST') for (const [k, x] of Object.entries(body as Record<string, string | Blob>)) form.append(k, x);
    const r = await appVoice(route.method === 'POST' ? new Request(req.url, { method: 'POST', body: form }) : req, {
      who: me?.id ?? null, env: process.env,
      within: async (id) => (await server<{ ok: boolean }>('rate_check', { key: `voice:${id}`, limit: me!.clips, window: '1 day' })).ok
    });
    return Response.json(r.body, { status: r.status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  }
};
