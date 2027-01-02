import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { randomToken, sha256 } from '@almash/kit/auth';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { VIEW_COOKIE } from '@/lib/view-cookie';

// An Admin looks at a client's or a crew company's account as that person sees it (0245). The pages are the person's own; who is asking is
// 'view:<sha256 of the key>' in place of an email or a session, and the database then reads for that account and refuses every write.
export interface View { kind: 'client' | 'crew'; id: string; name: string; ends_at: string; email: string | null; /** what stands for the person in every call */ who: string }
export const LOOKING = 'You are looking at this account as an Admin. Nothing can be changed here.';
const KEY = /^[A-Za-z0-9_-]{30,64}$/;
const name = () => VIEW_COOKIE(env.secureCookies);

/** The open look of this browser; 'ended' when its key is here and the look is over; null without one. */
export const viewNow = cache(async (): Promise<View | 'ended' | null> => {
  const key = await (async () => (await cookies()).get(name())?.value)().catch(() => undefined); // outside a request there is none
  if (!key) return null;
  return (KEY.test(key) ? await viewOf(key) : null) ?? 'ended';
});
export async function viewOf(key: string): Promise<View | null> {
  const v = await server<Omit<View, 'who'> | null>('view_as_state', { token_sha256: sha256(key) });
  return v ? { ...v, who: `view:${sha256(key)}` } : null;
}
/** Nothing is stored while somebody looks: the file would belong to a save that the database refuses. */
export const looking = async (): Promise<boolean> => (await viewNow()) !== null;

export const newView = () => { const key = randomToken(32); return { key, hash: sha256(key) }; };
export async function setViewCookie(key: string, endsAt: string) {
  (await cookies()).set(name(), key, { path: '/', httpOnly: true, secure: env.secureCookies, sameSite: 'lax', maxAge: Math.max(60, Math.ceil((Date.parse(endsAt) - Date.now()) / 1000) + 3600) });
}
/** Ends it: the key stops working in the database, then it leaves this browser. */
export async function endView(): Promise<View | null> {
  const jar = await cookies(), key = jar.get(name())?.value;
  const v = await viewNow();
  if (key) await server('view_as_end', { token_sha256: sha256(key) });
  jar.delete({ name: name(), path: '/', secure: env.secureCookies });
  return v === 'ended' ? null : v;
}
