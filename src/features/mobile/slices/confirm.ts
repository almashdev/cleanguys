import { amountText } from '@almash/kit/native-app/typing';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { done, fail } from '../respond';

// The confirm step of the app's money actions (refunds, payments, payouts, booking without a signature). The first call
// changes nothing: it answers the words to show and a signed, 5-minute `confirm_id` bound to the person, the action, its
// fields and the amount. The second call repeats the fields with `confirm: true`, the `confirm_id` and the amount it
// showed (`confirm_amount`). The server checks the amount again against the database, and each `confirm_id` works once,
// so a double tap runs the action once and the second tap is refused.

const TTL_S = 300;
const CONFIRM_KEYS = new Set(['confirm', 'confirm_id', 'confirm_amount']);
type P = Record<string, unknown>;
/** The fields of an action without the confirm fields, in a fixed order, hashed: what the confirm is bound to. */
export function fieldsHash(p: P): string {
  const keys = Object.keys(p).filter((k) => !CONFIRM_KEYS.has(k)).sort();
  return createHash('sha256').update(JSON.stringify(keys.map((k) => [k, p[k]]))).digest('base64url');
}
const mac = (body: string) => createHmac('sha256', env.sessionSecret()).update(`app-confirm:${body}`).digest('base64url');
interface Seal { a: string; s: string; v: string; h: string; n: string; e: number }

export function sealConfirm(o: { action: string; staff: string; value: string; params: P }, nowS = Math.floor(Date.now() / 1000)): string {
  const seal: Seal = { a: o.action, s: o.staff, v: o.value, h: fieldsHash(o.params), n: randomBytes(16).toString('base64url'), e: nowS + TTL_S };
  const body = Buffer.from(JSON.stringify(seal)).toString('base64url');
  return `${body}.${mac(body)}`;
}
export function openConfirm(v: unknown, nowS = Math.floor(Date.now() / 1000)): Seal | null {
  if (typeof v !== 'string' || v.length > 1000) return null;
  const [body, sig, extra] = v.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(mac(body)); const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(body, 'base64url').toString()) as Partial<Seal>;
    return typeof o.a === 'string' && typeof o.s === 'string' && typeof o.v === 'string' && typeof o.h === 'string' && typeof o.n === 'string' && typeof o.e === 'number' && o.e > nowS ? (o as Seal) : null;
  } catch { return null; }
}

/** Dollars as the person typed them ("25", "25.5", "$1,130.00") to cents, or null. */
export function typedCents(raw: unknown): number | null {
  const s = amountText(typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const c = Math.round(Number(s) * 100);
  return c > 0 ? c : null;
}
/** The amount as it is echoed back: cents as "25.00". */
export const echo = (cents: number) => (cents / 100).toFixed(2);

export const CONFIRM_STALE = 'The amount changed or the check ran out. Check it again, then confirm.';
export const CONFIRM_USED = 'That was already sent. Pull down to see it.';

/** The confirm step. `value` is the amount now (or the switch's new state), `words` what the person confirms.
 *  Answers the preview, a refusal, or null: confirmed and used up, so the action runs now. */
export async function confirmStep(o: { action: string; staff: string; params: P; value: string; words: string }): Promise<Response | null> {
  const p = o.params;
  if (p.confirm !== true) {
    return done({ message: o.words, confirm: { message: o.words, amount: o.value, confirm_id: sealConfirm({ action: o.action, staff: o.staff, value: o.value, params: p }) } });
  }
  const seal = openConfirm(p.confirm_id);
  const shown = typeof p.confirm_amount === 'string' ? p.confirm_amount : '';
  if (!seal || seal.a !== o.action || seal.s !== o.staff || seal.h !== fieldsHash(p) || seal.v !== o.value || shown !== o.value) return fail(CONFIRM_STALE, 'refused', 409);
  const fresh = (await server<{ fresh: boolean }>('sso_jti_remember', { jti: `confirm:${seal.n}`, expires: new Date(seal.e * 1000).toISOString() })).fresh;
  return fresh ? null : fail(CONFIRM_USED, 'refused', 409);
}
