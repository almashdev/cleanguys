import type { Received } from '@/server/uploads';
import type { SubCall } from '@/features/subs/glue';
import type { MobileAnswer, MobileRoute } from './contract';

// One answer shape for every mobile route: { ok: true, data } or { ok: false, error, code }.
const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
export const done = <T,>(data: T, status = 200) => Response.json({ ok: true, data } satisfies MobileAnswer<T>, { status, headers });
export const fail = (error: string, code: Extract<MobileAnswer<never>, { ok: false }>['code'], status: number, extra: Record<string, string> = {}) =>
  Response.json({ ok: false, error, code } satisfies MobileAnswer<never>, { status, headers: { ...headers, ...extra } });

/** What came of one photo or file: its upload id, or words. 429 and 503 are sent again by the app's queue. */
export const received = (r: Received) => (r.ok ? done({ upload: r.upload }) : fail(r.message, r.status === 429 ? 'rate' : 'refused', r.status));

/** The body of a POST as text, read only up to `cap` bytes whatever the content-length says; null when it is larger. */
export async function readBody(req: Request, cap: number): Promise<string | null> {
  return (await readBytes(req, cap))?.toString('utf8') ?? null;
}
/** The same for a form with a file: its fields by name, {} when it is not a form, null when it is larger than `cap`. */
export async function readForm(req: Request, cap: number): Promise<Record<string, unknown> | null> {
  const bytes = await readBytes(req, cap);
  if (!bytes) return null;
  try { return Object.fromEntries((await new Response(new Uint8Array(bytes), { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData()).entries()); } catch { return {}; }
}
async function readBytes(req: Request, cap: number): Promise<Buffer | null> {
  if (Number(req.headers.get('content-length') ?? '0') > cap) return null;
  if (!req.body) return Buffer.alloc(0);
  const reader = req.body.getReader(); const parts: Uint8Array[] = []; let n = 0;
  for (;;) {
    const { done: end, value } = await reader.read();
    if (end) break;
    n += value.byteLength;
    if (n > cap) { await reader.cancel().catch(() => undefined); return null; }
    parts.push(value);
  }
  return Buffer.concat(parts);
}

/** What a slice module gets for one request. `email` is the verified client email and `session` the crew session hash
 *  (null unless the route's auth asked for them); `params` holds every :param of the path. */
export interface MobileCtx {
  req: Request; route: MobileRoute; params: Record<string, string>; body: unknown;
  email: string | null; session: string | null;
  /** Set for a reviewer's made-up company (0281): what the crew's pages ask in place of the database. */ call?: SubCall;
}
/** A slice of the API (public pages, client, crew, partners, staff, Admin). A module with `auth: 'module'` routes
 *  checks its own callers (and answers `fail(..., 'auth', 401)` when they are not signed in). */
export interface MobileModule { routes: readonly MobileRoute[]; handle(ctx: MobileCtx): Promise<Response> }
