import { cookies } from 'next/headers';
import { open } from '@almash/kit/sso';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { staffCookie } from '@/server/session';

// Sign out: the session is revoked in the database (so a copied cookie is dead too) and the cookie is cleared.
export async function POST() {
  const jar = await cookies();
  const s = await open(jar.get(staffCookie())?.value, env.sessionSecret());
  if (s) await server('staff_revoke', { sid: s.sid });
  return new Response(null, { status: 303, headers: { location: '/sign-in', 'set-cookie': `${staffCookie()}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${env.secureCookies ? '; Secure' : ''}`, 'cache-control': 'no-store' } });
}
