import { normEmail, passwordTooLong } from '../../lib/identity';

// What the client slice's routes read from the app, checked and capped (pure, tested in client-read.test.ts).
export const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {});
export const str = (v: unknown, n: number): string => (typeof v === 'string' ? v.trim().slice(0, n) : '');
/** A quote, invoice or tip link token (a uuid) as the site accepts it. */
export const UUID_TOKEN = /^[0-9a-f-]{36}$/;

export function readEmail(b: unknown): string | null { const e = normEmail(str(obj(b).email, 254)); return /^[^\s@]{1,100}@[^\s@]{1,100}$/.test(e) ? e : null; }
export function readSignUp(b: unknown): { ok: true; v: { email: string; password: string } } | { ok: false; message: string } {
  const email = readEmail(b); const password = typeof obj(b).password === 'string' ? (obj(b).password as string) : '';
  if (!email) return { ok: false, message: 'Enter your email address.' };
  if (!password) return { ok: false, message: 'Choose a password.' };
  if (passwordTooLong(password)) return { ok: false, message: 'That password is too long. Use fewer than 72 characters.' };
  return { ok: true, v: { email, password } };
}

/** The tip a form asked for: one of the percent choices or an amount of the client's own (none: no tip). Same as the site's tipOf. */
export function readTip(b: unknown): Record<string, string> {
  const o = obj(b); const c = str(o.tip_choice, 10);
  if (c === 'other') return { tip: str(o.tip_amount, 12) };
  return /^[0-9]{1,3}$/.test(c) && c !== '0' ? { tip_pct: c } : {};
}

export type Stroke = Array<[number, number]>;
/** A drawn signature: at most 40 strokes of at most 400 points, each point two numbers from 0 to 1000. Null when it is not one. */
export function readStrokes(v: unknown): Stroke[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > 40) return null;
  const out: Stroke[] = [];
  for (const s of v) {
    if (!Array.isArray(s) || s.length === 0 || s.length > 400) return null;
    const pts: Stroke = [];
    for (const p of s) {
      if (!Array.isArray(p) || p.length !== 2) return null;
      const [x, y] = p as unknown[];
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > 1000 || y > 1000) return null;
      pts.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
    }
    out.push(pts);
  }
  return out;
}
/** A drawing with almost no ink is a tap, not a signature. */
export const hasInk = (s: Stroke[]): boolean => s.reduce((n, x) => n + x.length, 0) >= 8;

export const CHANGE_KINDS = ['reschedule', 'add_hours'] as const;
