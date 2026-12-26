// Who is calling, read the same way everywhere (security audit docs/security/audit-2026-11.md). Pure functions, so the
// unit test runs them and the client, crew, mobile and proxy paths cannot drift apart.

/**
 * One way to read an email address (checklist 20): Unicode NFKC, lower case, trimmed. An address that still holds a
 * character outside plain ASCII, or is longer than 254 characters (checklist 2), is refused ('' back), so two
 * look-alike addresses can never reach the same account.
 */
export function normEmail(v: unknown): string {
  if (typeof v !== 'string') return '';
  const e = v.normalize('NFKC').trim().toLowerCase();
  return e.length > 0 && e.length <= 254 && /^[\x21-\x7e]+@[\x21-\x7e]+$/.test(e) ? e : '';
}

/**
 * The email of a signed-in sign-in service user, only when the service has confirmed it (checklist 4, nOAuth): an
 * account whose address was never proven (an unconfirmed sign-up, or a provider that does not vouch for the address)
 * never reaches another person's quotes, jobs, invoices or crew company.
 */
export function verifiedEmail(user: { email?: string | null; email_confirmed_at?: string | null; confirmed_at?: string | null } | null | undefined): string | null {
  if (!user?.email || !(user.email_confirmed_at || user.confirmed_at)) return null;
  return normEmail(user.email) || null;
}

/**
 * The caller's network address, for rate limits, the bot check and the signing record (checklist 11). Only two headers
 * are believed, both set by our own front door (infra/site.caddy): CF-Connecting-IP, which Caddy removes from any
 * request that did not come from a Cloudflare address, and X-Real-IP, which Caddy writes from the connection itself.
 * The forwarded-for list is never read: its left side is whatever the caller typed.
 */
const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{2,45})$/i;
export function clientIpFrom(get: (name: string) => string | null | undefined): string | null {
  for (const name of ['cf-connecting-ip', 'x-real-ip']) {
    const v = (get(name) ?? '').trim();
    if (v && v.length <= 45 && IP.test(v)) return v;
  }
  return null;
}

/** The first half of an IPv6 address: one home or phone has the whole second half to itself, so it is one caller. */
function network64(ip: string): string {
  const [head = '', tail] = ip.toLowerCase().split('::');
  const a = head.split(':').filter(Boolean), b = tail === undefined ? [] : tail.split(':').filter(Boolean);
  const all = tail === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return `${all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
/** The address a rate limit counts: on the live site a request without one shares a single bucket, so limits never fail open. */
export const rateAddress = (ip: string | null, live: boolean): string | null => (ip ? (ip.includes(':') ? network64(ip) : ip) : live ? '0.0.0.0' : null);

/** Passwords: the sign-in service hashes with bcrypt, which reads only the first 72 bytes (checklist 2). */
export const MAX_PASSWORD_BYTES = 72;
export const passwordTooLong = (p: string) => new TextEncoder().encode(p).length > MAX_PASSWORD_BYTES;
