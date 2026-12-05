// The CleanGuys API client (server contract: src/features/mobile/contract.ts in the site). Pure TypeScript: no React
// Native import, so it runs under node --test. Tokens are passed in; storage is session.ts's job.

export const API_VERSION = 1;
export type ApiError = { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'offline' };
export type Answer<T> = { ok: true; data: T } | ApiError;
export type Who = 'public' | 'client' | 'crew';

export interface Meta { version: number; min_build: number; site: string; help: string; privacy: string; terms: string; create_account: string; services: Array<{ slug: string; name: string; blurb: string }> }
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
/** Where the tokens live. `refresh` gets a new client token after an expired one, or null when the person must sign in again. */
export interface TokenStore { get(who: 'client' | 'crew'): Promise<string | null>; refresh(): Promise<string | null> }

export function createApi(base: string, build: number, store: TokenStore, f: Fetch = fetch as unknown as Fetch) {
  async function once<T>(who: Who, method: 'GET' | 'POST', path: string, token: string | null, body?: unknown): Promise<Answer<T>> {
    const headers: Record<string, string> = { accept: 'application/json', 'x-cleanguys-build': String(build) };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    try {
      const r = await f(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' };
    }
  }
  async function call<T>(who: Who, method: 'GET' | 'POST', path: string, body?: unknown): Promise<Answer<T>> {
    const token = who === 'public' ? null : await store.get(who);
    const r = await once<T>(who, method, path, token, body);
    // a client token that ran out is renewed once, then the call is tried again
    if (!r.ok && r.code === 'auth' && who === 'client' && token) {
      const next = await store.refresh();
      if (next) return once<T>(who, method, path, next, body);
    }
    return r;
  }
  const seg = (s: string) => encodeURIComponent(s);
  return {
    meta: () => call<Meta>('public', 'GET', '/meta'),
    signIn: (email: string, password: string) => call<Tokens>('public', 'POST', '/auth/sign-in', { email, password }),
    refresh: (refresh_token: string) => call<Tokens>('public', 'POST', '/auth/refresh', { refresh_token }),
    crewBegin: (email: string) => call<{ message: string }>('public', 'POST', '/auth/crew/begin', { email }),
    crewFinish: (token: string) => call<{ token: string; expires_in_days: number }>('public', 'POST', '/auth/crew/finish', { token }),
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
