import { guideMeBody } from '@almash/kit/guide-me';
import { bearerToken } from '@/features/mobile/contract';
import { fail, done } from '@/features/mobile/respond';
import { staffSession } from '@/features/mobile/slices/staff';
import { server } from '@/lib/db';
import { FLOWS } from './flows';
import { tokenClient } from '@/lib/supabase/token';
import { verifiedEmail } from '@/lib/identity';

// Guide me for the phone app (REQ-094): the same two database functions as the website route src/app/api/guide-me/route.ts
// (kit_guide_me_state, kit_guide_me_do), for the signed-in staff member or client. The person is the one the token proves,
// never an id from the body. `?as=client` reads the client's token, anything else the staff token.
async function who(req: Request): Promise<{ kind: 'client' | 'staff'; id: string } | null> {
  if (new URL(req.url).searchParams.get('as') === 'client') {
    const t = bearerToken(req.headers.get('authorization'), 'client');
    const s = tokenClient();
    if (!t || !s) return null;
    const { data } = await s.auth.getUser(t);
    return data.user && verifiedEmail(data.user) ? { kind: 'client', id: data.user.id } : null;
  }
  const s = await staffSession(req);
  return s && !s.suspended ? { kind: 'staff', id: s.id } : null;
}

export async function guideMeAnswer(req: Request, method: 'GET' | 'POST', body: unknown): Promise<Response> {
  const p = await who(req);
  if (!p) return fail('Sign in again to continue.', 'auth', 401);
  // the step files travel with the state, so the app always walks the same steps as the website (one source: flows/*.json)
  if (method === 'GET') return done({ ...((await server('kit_guide_me_state', { p_kind: p.kind, p_id: p.id }).catch(() => null)) ?? { on: false, run: null }), flows: FLOWS });
  const b = guideMeBody(body);
  if (!b) return fail('Unknown operation.', 'bad_request', 400);
  const r = await server('kit_guide_me_do', { p_kind: p.kind, p_id: p.id, p: b }).catch(() => null);
  return r ? done(r) : fail('Guide me could not save that.', 'refused', 400);
}
