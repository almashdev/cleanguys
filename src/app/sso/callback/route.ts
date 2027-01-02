import { exchangeCode, HubKeys, newSession, readFlowCookie, seal, verifyAssertion } from '@almash/kit/sso';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { hubData, ROLE_MAP, staffCookie } from '@/server/session';

// Steps 5 to 7 of hub sign-in: check the state, trade the code for the assertion on the private network, verify every
// claim (signature, audience, age, nonce, second factor, role, single use), then start the CleanGuys session.
let keys: HubKeys | null = null;
const hubKeys = () => (keys ??= new HubKeys(env.hubInternalUrl()));

function cookieValue(req: Request, name: string): string | undefined {
  return req.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
}
const refuse = (why: string) => new Response(null, { status: 302, headers: { location: `/sign-in?problem=${why}`, 'cache-control': 'no-store' } });

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ssoCookie = env.secureCookies ? '__Host-cleanguys_sso' : 'cleanguys_sso';
  const flow = readFlowCookie(cookieValue(req, ssoCookie), url.searchParams.get('state'));
  if (!flow) return refuse('state');
  const assertion = await exchangeCode(hubData, url.searchParams.get('code') ?? '');
  if (!assertion) return refuse('hub');
  const v = await verifyAssertion(assertion, {
    slug: env.slug, nonce: flow.nonce, roles: Object.keys(ROLE_MAP), keys: hubKeys(), issuer: env.hubIssuer,
    jti: { remember: async (jti, expires) => (await server<{ fresh: boolean }>('sso_jti_remember', { jti, expires: expires.toISOString() })).fresh }
  });
  if (!v.ok) return refuse(v.reason === 'no_second_factor' ? 'second-step' : v.reason === 'unknown_role' ? 'role' : 'token');
  const c = v.claims;
  const role = ROLE_MAP[c.role];
  if (!role) return refuse('role');
  // an assertion from before the hub ended this person, or changed their role, opens nothing
  const entry = await server<{ refused?: boolean }>('staff_sync', { staff_id: c.sub, email: c.email, name: c.name, role, owner: c.owner, mv: c.mv, signed_in: true });
  if (entry.refused) return refuse('token');
  const session = newSession({ sid: c.sid, sub: c.sub, role, functions: c.functions, aal: c.aal, sfa: c.sfa, mv: c.mv });
  const value = await seal(session, env.sessionSecret());
  const flags = `Path=/; Max-Age=${12 * 3600}; HttpOnly; SameSite=Lax${env.secureCookies ? '; Secure' : ''}`;
  const h = new Headers({ location: flow.next, 'cache-control': 'no-store' });
  h.append('set-cookie', `${staffCookie()}=${value}; ${flags}`);
  h.append('set-cookie', `${ssoCookie}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${env.secureCookies ? '; Secure' : ''}`);
  return new Response(null, { status: 302, headers: h });
}
