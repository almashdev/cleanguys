import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { applyCheck, cookieName, open, seal, standing, type CheckReply, type StaffSession } from '@almash/kit/sso';
import { signRequest } from '@almash/kit/internal';
import { env } from '@/lib/env';
import { server } from '@/lib/db';

// The staff session after hub sign-in: a signed cookie, checked on every request against the revoked list and the
// person's row, and against the hub every 5 minutes. Suspending a person ends access at once.
export const ROLES = ['admin', 'sales', 'dispatch', 'finance'] as const;
export type Role = (typeof ROLES)[number];
/** Hub roles to CleanGuys roles. An unknown hub role is no access, never a default. */
export const ROLE_MAP: Record<string, Role> = { admin: 'admin', owner: 'admin', sales: 'sales', dispatch: 'dispatch', ops: 'dispatch', operations: 'dispatch', finance: 'finance' };

export const cookieFlags = () => (env.secureCookies ? '' : 'insecure');
/** In production the cookie is __Host- and Secure; the local end-to-end run over http uses a plain name. */
export const staffCookie = () => (env.secureCookies ? cookieName(env.slug) : 'cleanguys_staff');

/** Sign a call to the hub's internal API. */
function hubFetch(path: string, body: unknown): Promise<Response> {
  const raw = JSON.stringify(body);
  const { keyId, secret } = env.toHub;
  if (!keyId || !secret) throw new Error('hub key missing');
  return fetch(env.hubInternalUrl().replace(/\/$/, '') + path, {
    method: 'POST', body: raw, signal: AbortSignal.timeout(4000),
    headers: { 'content-type': 'application/json', ...signRequest({ keyId, secret, method: 'POST', pathAndQuery: path, body: raw }) }
  });
}
export async function hubPost(path: string, body: unknown): Promise<unknown> {
  const res = await hubFetch(path, body);
  if (!res.ok) throw new Error(`hub answered ${res.status}`);
  return res.json();
}
/** The hub's /internal/v1 answers come in an envelope `{ data, next_cursor, as_of }`: this is the `data`. */
export const hubData = async (path: string, body: unknown): Promise<unknown> => {
  const j = (await hubPost(path, body)) as { data?: unknown } | null;
  return j && typeof j === 'object' && 'data' in j && 'as_of' in j ? j.data : j;
};
/** A hub call whose refusals matter: the `data` on success, else the HTTP status and the hub's problem code
 *  (`{ error: { code } }`). It throws only when the hub cannot be reached. */
export async function hubAsk<T>(path: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; status: number; code: string }> {
  const res = await hubFetch(path, body);
  const j = (await res.json().catch(() => null)) as { data?: T; error?: { code?: unknown } } | null;
  if (res.ok) return { ok: true, data: (j?.data ?? null) as T };
  return { ok: false, status: res.status, code: typeof j?.error?.code === 'string' ? j.error.code : '' };
}

export interface Staff { id: string; aal: string; role: Role; sid: string; session: StaffSession; grace: boolean }

async function read(): Promise<(Staff & { suspended: boolean }) | null> {
  const jar = await cookies();
  const s = await open(jar.get(staffCookie())?.value, env.sessionSecret());
  if (!s) return null;
  // one call also marks the person seen (the inactivity rule, 0050) and says whether they are suspended
  const state = await server<{ revoked: boolean; active: boolean; role: string | null; suspended?: boolean }>('session_state', { sid: s.sid, staff_id: s.staff_id, since: s.exp - 12 * 3600 });
  if (state.revoked || !state.active || !state.role) return null;
  let session = s;
  let grace = false;
  const st = standing(s, false);
  if (st.state === 'ended') return null;
  if (st.state === 'check') {
    try {
      const reply = (await hubData('/internal/v1/sso/check', { sid: s.sid, biz: env.slug })) as CheckReply;
      const next = applyCheck(s, reply);
      if (!next) { await server('staff_revoke', { sid: s.sid }); return null; }
      session = next;
      // a server component cannot write cookies; the refreshed session is written by the next action or route
      try { jar.set(staffCookie(), await seal(session, env.sessionSecret()), { path: '/', httpOnly: true, secure: env.secureCookies, sameSite: 'lax', maxAge: Math.max(1, session.exp - Math.floor(Date.now() / 1000)) }); } catch { /* read-only here */ }
    } catch {
      const after = standing(s, false, undefined, false);
      if (after.state === 'ended') return null;
      grace = true;
    }
  }
  return { id: session.staff_id, aal: session.aal, role: state.role as Role, sid: session.sid, session, grace, suspended: state.suspended === true };
}
/** The session as it is, for the restore page and the way to it: everything else reads staff(). One read per request. */
export const readSession = cache(read);
/** The signed-in staff member, or null: a person whose access is paused is nobody here. */
export const staff = async (): Promise<Staff | null> => { const s = await readSession(); return s && !s.suspended ? s : null; };

export async function requireStaff(next = '/staff'): Promise<Staff> {
  const s = await readSession();
  if (!s) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  // suspended after days without the portal: only the restore page opens (the door refuses them too)
  if (s.suspended) redirect('/staff-restore');
  return s;
}
export async function requireAdmin(next = '/admin'): Promise<Staff> {
  const s = await requireStaff(next);
  if (s.role !== 'admin') redirect('/staff/no-access');
  return s;
}
