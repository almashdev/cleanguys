import { timingSafeEqual } from 'node:crypto';
import { gscExchange } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { server } from '@/lib/db';
import { env } from '@/lib/env';
import { staff } from '@/server/session';

export const dynamic = 'force-dynamic';
const STATE = `${env.slug}_gsc_state`;
const back = (why: string) => new Response(null, { status: 303, headers: { location: `/staff/seo?gsc=${why}`, 'cache-control': 'no-store', 'set-cookie': `${STATE}=; Path=/staff/seo; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Google sends the Admin back here with a one-time code. The refresh token goes straight to the database vault
// (app.gsc_connect checks the person is an Admin); it is never logged and never reaches the browser.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const cookie = (name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  const me = await staff();
  const state = cookie(STATE), code = url.searchParams.get('code');
  if (!me || me.role !== 'admin' || !state || !code || !same(state, url.searchParams.get('state') ?? '')) return back('failed');
  try {
    const got = await gscExchange(gscConfig(env.siteOrigin), code);
    if (!got.scopeOk) return back('scope');
    if (!got.refreshToken) return back('failed');
    await server('gsc_connect', { token: got.refreshToken, email: got.email ?? '', staff: me.id });
    return back('ok');
  } catch (e) {
    return back((e as { code?: string }).code === '55000' ? 'vault' : 'failed');
  }
}
