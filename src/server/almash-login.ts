import 'server-only';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { customerLoginRoutes, type OpenCustomerSession } from '@almash/kit/customer-login';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { configured } from '@/server/client';
import { thisDevice, type Device } from '@/server/sign-in-device';

// The client's own session, once the email address is proven: by the hub ("Continue with your Almash account", REQ-114) or by our
// own one-use link or code (app.client_login). It opens with a one-time link that is made and used here and never sent. A client's data is found by that address, so an
// address with no sign-in yet gets one, as with the email link.

type Opened = { ok: true; session: Session | null } | { ok: false; reason: 'closed' | 'switched_off' };
/** Opens the session of a proven address with `client`, which keeps it (cookies) or hands it back (the phone app). `closed` when
 *  the sign-in is blocked, `switched_off` when the sign-in service does not answer. Only for an address proven a moment ago. */
export async function provenSession(email: string, client: Pick<SupabaseClient, 'auth'>, from: Device): Promise<Opened> {
  try {
    const admin = createServiceClient().auth.admin;
    for (let tries = 0; tries < 3; tries++) {
      const { data, error } = await admin.generateLink({ type: 'magiclink', email });
      if (error || !data.user || !data.properties) return { ok: false, reason: 'switched_off' };
      const { user, properties: { verification_type: type, hashed_token } } = data;
      if (user.banned_until && Date.parse(user.banned_until) > Date.now()) return { ok: false, reason: 'closed' };
      // Somebody made this sign-in for an address they never proved: its password, sessions, links and second step go with it, and
      // the person who did prove the address gets a new one. ("signup" is a sign-in this very call made.)
      if (type !== 'signup' && !user.email_confirmed_at) {
        const gone = await admin.deleteUser(user.id);
        if (gone.error) return { ok: false, reason: 'switched_off' };
        continue;
      }
      const v = await client.auth.verifyOtp({ type: type === 'signup' ? 'signup' : 'magiclink', token_hash: hashed_token });
      if (v.error) return { ok: false, reason: v.error.code === 'user_banned' ? 'closed' : 'switched_off' };
      await server('client_welcome', { email }).catch(() => undefined);   // the first sign-in gets a welcome, once (0219)
      await server('client_signed_in', { email, ...from }).catch(() => undefined);   // a device we have not seen is told by email (0230)
      return { ok: true, session: v.data.session };
    }
  } catch { /* the sign-in service is away: nobody is signed in */ }
  return { ok: false, reason: 'switched_off' };
}
/** The same for this browser: the session goes into its cookies. */
export async function openClient(email: string): Promise<Opened> {
  return configured() && process.env.SUPABASE_SERVICE_ROLE_KEY ? provenSession(email, await createClient(), await thisDevice()) : { ok: false, reason: 'switched_off' };
}
const openCustomerSession: OpenCustomerSession = async ({ email }) => { const r = await openClient(email); return r.ok ? { ok: true, setCookies: [] } : r; };

let routes: ReturnType<typeof customerLoginRoutes> | null = null;
export const almashLogin = () => (routes ??= customerLoginRoutes({
  slug: env.slug,
  env: { hubPublicUrl: env.hubPublicUrl, hubInternalUrl: process.env.HUB_INTERNAL_URL, hubIssuer: env.hubIssuer, keyId: env.toHub.keyId, keySecret: env.toHub.secret },
  jti: { remember: async (jti, expires) => (await server<{ fresh: boolean }>('sso_jti_remember', { jti, expires: expires.toISOString() })).fresh },
  hosts: [new URL(env.siteOrigin).host],   // never a partner site
  signInPath: '/account/login',
  openCustomerSession
}));
