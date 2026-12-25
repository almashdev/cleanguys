import 'server-only';
import { customerLoginRoutes, type OpenCustomerSession } from '@almash/kit/customer-login';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { configured } from '@/server/client';

// "Continue with your Almash account" for clients (REQ-114). The hub proves the email address; this file opens CleanGuys' own
// session for it with a one-time link that is made and used here and never sent. A client's data is found by that address, so an
// address with no sign-in yet gets one, as with the email link.

/** Opens the session of a proven address. `closed` when the sign-in is blocked, `switched_off` when sign-in does not answer. */
export const openClientSession: OpenCustomerSession = async ({ email }) => {
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { ok: false, reason: 'switched_off' };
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
      const v = await (await createClient()).auth.verifyOtp({ type: type === 'signup' ? 'signup' : 'magiclink', token_hash: hashed_token });
      if (v.error) return { ok: false, reason: v.error.code === 'user_banned' ? 'closed' : 'switched_off' };
      return { ok: true, setCookies: [] };   // the sign-in client sets its cookies through next/headers
    }
  } catch { /* the sign-in service is away: nobody is signed in */ }
  return { ok: false, reason: 'switched_off' };
};

let routes: ReturnType<typeof customerLoginRoutes> | null = null;
export const almashLogin = () => (routes ??= customerLoginRoutes({
  slug: env.slug,
  env: { hubPublicUrl: env.hubPublicUrl, hubInternalUrl: process.env.HUB_INTERNAL_URL, hubIssuer: env.hubIssuer, keyId: env.toHub.keyId, keySecret: env.toHub.secret },
  jti: { remember: async (jti, expires) => (await server<{ fresh: boolean }>('sso_jti_remember', { jti, expires: expires.toISOString() })).fresh },
  hosts: [new URL(env.siteOrigin).host],   // never a partner site
  signInPath: '/account/login',
  openCustomerSession: openClientSession
}));
