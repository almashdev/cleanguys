// The CleanGuys API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React
// Native import, so it runs under node --test. Tokens are passed in; storage is session.ts's job.

export const API_VERSION = 1;
import { createClient, type Answer, type ApiError } from '@almash/kit/native-app/api-core';
import type { Proof } from '@almash/kit/attest';
export type { Answer, ApiError };
/** Who a call is made as. Each portal role has its own token (see session.ts); 'public' sends none. */
export type Role = 'client' | 'crew' | 'staff' | 'fleet' | 'investor';
export type Who = 'public' | Role;

export interface Meta { version: number; min_build: number; site: string; help: string; privacy: string; terms: string; create_account: string; /** The company's line; an older site does not say it. */ phone?: string; services: Array<{ slug: string; name: string; blurb: string }> }
export interface Tokens { token: string; refresh_token: string; expires_in: number }
export interface JobRow { id: string; job_number: string; status: string; service: string; date: string | null; preferred_date: string | null; total_cents: number }
export interface Account {
  customer: { name: string | null; phone: string | null } | null;
  quotes: Array<{ number: string; status: string; token: string; service: string; total_cents: number; open: boolean; created_at: string }>;
  requests: Array<{ number: string; service: string; created_at: string }>;
  jobs: JobRow[];
  invoices: Array<{ id: string; number: string; status: string; token: string; amount_cents: number; due_date: string | null; paid_at: string | null; job_number: string | null }>;
}
export interface CrewJobRow { id: string; job_number: string; status: string; service: string; city: string | null; date: string | null; start: string | null; end: string | null; payout_cents: number | null }
export interface CrewHome { company: { name: string; status: string }; offers: Array<CrewJobRow & { offer_id: string; offer_payout_cents: number; expires_at: string }>; today: CrewJobRow[]; upcoming: CrewJobRow[] }
export interface Booking { service: string; property_type: string; address: string; city: string; postal: string; preferred_date: string; message: string }

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>;
/** The signed-out writes that carry the phone check (the server marks the same routes `attest: true`). */
export const ATTEST_PATHS: readonly string[] = ['/public/contact', '/public/quote', '/public/apply', '/public/partner-request', '/client/quote-request', '/client/gifts/buy',
  '/auth/email-code', '/auth/crew/begin', '/fleet/auth/begin', '/investor/auth/begin', '/chat/open'];
/** The server's side of the phone check: a one-use challenge, and (iPhone, once per install) keeping the App Attest key. */
export interface AttestAsk {
  challenge(purpose: 'register' | 'form'): Promise<{ challenge: string; project: string | null } | null>;
  register(p: { keyId: string; attestation: string; challenge: string }): Promise<boolean>;
}
/** The phone's proof for the exact body text (src/attest.ts, the kit's attestBody), or null when it cannot give one. */
export type Attest = (body: string, ask: AttestAsk) => Promise<Proof | null>;
/** Where the tokens live. `refresh` gets a new client token after an expired one, or null when the person must sign in again. */
export interface TokenStore { get(who: Role): Promise<string | null>; refresh(): Promise<string | null> }

/** Does this sign-in token end within a minute? One that cannot be read counts as good: the server decides. */
export function runsOut(token: string, now = Date.now()): boolean {
  try { const { exp } = JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number }; return typeof exp === 'number' && exp * 1000 < now + 60_000; } catch { return false; }
}

export function createApi(base: string, build: number, store: TokenStore, f: Fetch = fetch as unknown as Fetch, attest?: Attest) {
  const once = <T>(token: string | null, method: 'GET' | 'POST', path: string, body?: unknown, header?: Record<string, string>): Promise<Answer<T>> => {
    const send: Fetch = header ? (url, init) => f(url, { ...init, headers: { ...init.headers, ...header } }) : f;
    const c = createClient(base, build, 'x-cleanguys-build', async () => token, send);
    return method === 'GET' ? c.get<T>(path) : c.post<T>(path, body);
  };
  const ask: AttestAsk = {
    challenge: async (purpose) => { const r = await once<{ challenge: string; project: string | null }>(null, 'GET', `/attest/challenge?purpose=${purpose}`); return r.ok ? r.data : null; },
    register: async (p) => (await once<Record<string, never>>(null, 'POST', '/attest/register', p)).ok
  };
  /** A signed-out form: the phone's proof over a one-use challenge and the exact body text, sent in `x-attest`. The
   *  client sends JSON.stringify(body), so the text proved here is the text sent. A phone without a proof sends none. */
  async function proofHeader(body: unknown): Promise<Record<string, string> | undefined> {
    const proof = attest ? await attest(JSON.stringify(body ?? {}), ask).catch(() => null) : null;
    return proof ? { 'x-attest': JSON.stringify(proof) } : undefined;
  }
  /** A signed-in client chats as themselves: their chat answers only to their sign-in. */
  async function asClient(): Promise<Record<string, string>> { const t = await token('client').catch(() => null); return t ? { authorization: `Bearer ${t}` } : {}; }
  async function call<T>(who: Who, method: 'GET' | 'POST', path: string, body?: unknown, /** a save that may be sent twice: the same key is the same save */ key?: string): Promise<Answer<T>> {
    const header = who === 'public' && method === 'POST' && (path === '/chat' || ATTEST_PATHS.includes(path)) ? { ...(path === '/chat' ? {} : await proofHeader(body)), ...(path.startsWith('/chat') ? await asClient() : {}) } : key ? { 'idempotency-key': key } : undefined;
    const token = who === 'public' ? null : await store.get(who);
    const r = await once<T>(token, method, path, body, header);
    // a client token that ran out is renewed once, then the call is tried again
    if (!r.ok && r.code === 'auth' && who === 'client' && token) {
      const next = await store.refresh();
      if (next) return once<T>(next, method, path, body, header);
    }
    return r;
  }
  /** A token for a file that is sent outside `call`: the client's is renewed a minute before it runs out. */
  async function token(who: Role): Promise<string | null> {
    const t = await store.get(who);
    if (!t || who !== 'client' || !runsOut(t)) return t;
    return (await store.refresh()) ?? t;
  }
  const seg = (s: string) => encodeURIComponent(s);
  return {
    /** The typed call every portal slice builds on: src/api/<slice>.ts wraps it with its own routes. */
    call, token,
    meta: () => call<Meta>('public', 'GET', '/meta'),
    signIn: (email: string, password: string, device?: string) => call<Tokens>('public', 'POST', '/auth/sign-in', { email, password, device }),
    refresh: (refresh_token: string) => call<Tokens>('public', 'POST', '/auth/refresh', { refresh_token }),
    crewBegin: (email: string) => call<{ message: string }>('public', 'POST', '/auth/crew/begin', { email }),
    crewFinish: (token: string, device?: string) => call<{ token: string; expires_in_days: number }>('public', 'POST', '/auth/crew/finish', { token, device }),
    /** An app store reviewer's code: opens the site's made-up crew company. */
    crewCode: (code: string) => call<{ token: string; expires_in_days: number }>('public', 'POST', '/auth/crew/code', { code }),
    signOut: () => call<Record<string, never>>('client', 'POST', '/auth/sign-out', {}),
    crewSignOut: () => call<Record<string, never>>('crew', 'POST', '/crew/sign-out', {}),
    me: () => call<Account>('client', 'GET', '/me'),
    book: (b: Booking) => call<{ number: string; message: string; in_service_area: boolean | null }>('client', 'POST', '/bookings', b),
    job: (id: string) => call<Record<string, unknown> & { job_number: string; status: string; service: string }>('client', 'GET', `/jobs/${seg(id)}`),
    crewHome: () => call<CrewHome>('crew', 'GET', '/crew/home'),
    crewJobs: () => call<{ open: CrewJobRow[]; done: CrewJobRow[] }>('crew', 'GET', '/crew/jobs'),
    crewJob: (id: string) => call<Record<string, unknown> & { job_number: string; status: string; service: string }>('crew', 'GET', `/crew/jobs/${seg(id)}`),
    crewStatus: (id: string, status: 'en_route' | 'in_progress' | 'completed') => call<Record<string, never>>('crew', 'POST', `/crew/jobs/${seg(id)}/status`, { status }),
    crewClock: (id: string, action: 'in' | 'out', lat: number | null, lng: number | null) => call<Record<string, never>>('crew', 'POST', `/crew/jobs/${seg(id)}/clock`, { action, lat, lng }),
    crewOffer: (id: string, answer: 'accept' | 'decline') => call<Record<string, never>>('crew', 'POST', `/crew/offers/${seg(id)}/answer`, { answer }),
    // phone alerts: the client's and the crew's routes differ only by their prefix
    pushRegister: (role: 'client' | 'crew', token: string, platform: 'ios' | 'android', device: string) => call<Record<string, never>>(role, 'POST', role === 'crew' ? '/crew/push' : '/push', { token, platform, device }),
    pushRemove: (role: 'client' | 'crew', token: string | null) => call<Record<string, never>>(role, 'POST', role === 'crew' ? '/crew/push/remove' : '/push/remove', { token }),
    pushTest: (role: 'client' | 'crew') => call<{ n: number }>(role, 'POST', role === 'crew' ? '/crew/push/test' : '/push/test', {})
  };
}
export type Api = ReturnType<typeof createApi>;

/** Money in cents as the site shows it (CAD). */
export const money = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format((cents || 0) / 100);
/** "en_route" as words. */
export const words = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
/** The link token from an email link (https://cleanguys.ca/subcontractor/sign-in/<token>), or null. */
export function linkToken(url: string): string | null { const m = /^(?:https:\/\/cleanguys\.ca|cleanguys:\/)\/subcontractor\/sign-in\/([A-Za-z0-9_-]{30,64})(?:[/?#]|$)/.exec(url); return m ? m[1]! : null; }
