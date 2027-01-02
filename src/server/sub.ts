import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { randomToken, sha256 } from '@almash/kit/auth';
import type { Track } from '@almash/kit/steps';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import type { ServerName } from '@/lib/db/types';
import { documents } from '@/integrations/esign';
import { looking, LOOKING, viewNow } from '@/server/view-as';
import { deleteSignInByEmail } from '@/server/client';

// The subcontractor portal's sign-in: a one-use link by email, then a session cookie. Only the SHA-256 of each token
// is in the database (app.sub_login, app.sub_session); every read and write passes the session's hash and the
// database finds the company from it, so a company only ever reaches its own rows.
export const subCookie = () => (env.secureCookies ? '__Host-cg_sub' : 'cg_sub');
export const newToken = () => randomToken(32);
export const tokenHash = (t: string) => sha256(t);
const TOKEN = /^[A-Za-z0-9_-]{30,64}$/;

/** The session hash of this request, or null (no cookie, or a malformed one). */
export const subSession = cache(async (): Promise<string | null> => {
  const v = await viewNow();
  if (v) return v !== 'ended' && v.kind === 'crew' ? v.who : null;
  const t = (await cookies()).get(subCookie())?.value;
  return t && TOKEN.test(t) ? tokenHash(t) : null;
});

/** One call for the signed-in company. A refusal "Sign in again" sends the person to the sign-in page. */
export async function subCall<T = Record<string, unknown>>(name: ServerName, p: Record<string, unknown> = {}): Promise<T> {
  const session = await subSession();
  if (!session) redirect('/subcontractor/sign-in');
  return server<T>(name, { ...p, session });
}
export async function setSubCookie(token: string, days: number) {
  (await cookies()).set(subCookie(), token, { path: '/', httpOnly: true, secure: env.secureCookies, sameSite: 'lax', maxAge: days * 86400 });
}
export async function clearSubCookie() { (await cookies()).delete(subCookie()); }

export interface SubHome {
  company: { id: string; name: string; status: string; paused_reason: string | null; contact_name: string | null; legal_name: string | null; business_number: string | null; phone: string | null; email: string;
    address: string | null; city: string | null; postal: string | null; services: string[]; areas: string[]; rating: number | null; review_count: number | null; agreement_signed_at: string | null };
  steps: Record<'details' | 'services' | 'insurance' | 'wsib' | 'payouts' | 'agreement', boolean>;
  /** The private page to book a call while it joins (0257), else null. */
  call: { url: string; when: string | null } | null;
  /** Its guided steps while it joins (0182), else null. */
  track: Track | null;
  documents: Array<{ id: string; kind: string; expires_on: string; status: string; note: string | null; created_at: string; key: string }>;
  payouts_account: { payouts_enabled: boolean; details_submitted: boolean; currently_due: string[] } | null;
  offers: Array<SubJobRow & { offer_id: string; mode: string; offer_payout_cents: number; expires_at: string }>;
  today: SubDayJob[]; upcoming: SubJobRow[];
  /** Announced changes of the terms, with their words (0219). */
  terms: Array<{ title: string; detail: string; from: string }>;
  /** Its own pay terms in words (0260), null while the standard ones count; a new agreement to sign (0262). */
  pay_terms: { words: string[]; since: string; done: number | null; days: number } | null;
  sign_again: { what: string; due: string; late: boolean } | null;
  notices: Array<{ id: number; title: string; url: string; at: string; read: boolean }>; unread: number;
  options: { services: Array<{ slug: string; name: string }>; areas: Array<{ slug: string; name: string }> };
}
/** Today's job: where it is and, while the job is open and theirs, who to call (0120). */
export interface SubDayJob extends SubJobRow { address: string; client: string | null; client_phone: string | null; alt_contact: { name: string; phone: string | null } | null }
export interface SubJobRow { id: string; job_number: string; status: string; service: string; city: string | null; date: string | null; start: string | null; end: string | null; payout_cents: number | null; site: boolean; area?: string | null }

/** A photo or document read from its own bytes, stored under a key the server made, in the private store. */
export async function storeFile(file: File, prefix: string, rule: 'photo' | 'document'): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  if (!file || typeof file.arrayBuffer !== 'function' || file.size === 0) return { ok: false, message: 'Choose a file first.' };
  if (await looking()) return { ok: false, message: LOOKING };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, RULES[rule]);
  if (!check.ok) return check;
  const key = storageKey(prefix, check.ext);
  try { await documents().put(key, bytes, check.contentType); } catch { return { ok: false, message: 'The file could not be saved. Try again.' }; }
  return { ok: true, key };
}

/** "Delete our account" (0275), the same for the site and the app: the database refuses or erases, then the company's files
 *  and its old email sign-in go. The account is gone once the database answers, so a file that fails to go is not an error. */
export async function deleteCompany(session: string, confirm: string): Promise<void> {
  const r = await server<{ files: string[]; sign_in: string | null }>('sub_delete', { session, confirm });
  await Promise.all(r.files.map((k) => documents().delete(k).catch(() => console.error('crew delete: a file stayed', k))));
  if (r.sign_in) await deleteSignInByEmail(r.sign_in).catch(() => console.error('crew delete: the email sign-in stayed'));
}
