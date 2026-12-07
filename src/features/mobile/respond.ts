import type { MobileAnswer, MobileRoute } from './contract';

// One answer shape for every mobile route: { ok: true, data } or { ok: false, error, code }.
const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
export const done = <T,>(data: T, status = 200) => Response.json({ ok: true, data } satisfies MobileAnswer<T>, { status, headers });
export const fail = (error: string, code: Extract<MobileAnswer<never>, { ok: false }>['code'], status: number, extra: Record<string, string> = {}) =>
  Response.json({ ok: false, error, code } satisfies MobileAnswer<never>, { status, headers: { ...headers, ...extra } });

/** What a slice module gets for one request. `email` is the verified client email and `session` the crew session hash
 *  (null unless the route's auth asked for them); `params` holds every :param of the path. */
export interface MobileCtx {
  req: Request; route: MobileRoute; params: Record<string, string>; body: unknown;
  email: string | null; session: string | null;
}
/** A slice of the API (public pages, client, crew, partners, staff, Admin). A module with `auth: 'module'` routes
 *  checks its own callers (and answers `fail(..., 'auth', 401)` when they are not signed in). */
export interface MobileModule { routes: readonly MobileRoute[]; handle(ctx: MobileCtx): Promise<Response> }
