import { createHash, randomBytes } from 'node:crypto';

// The app sign-in of clients and of the fleet and investor portals: a one-use code by email, then a token. Pure code (no
// server or database import) so the unit tests and the slice modules share it. Only SHA-256 hashes are stored by the database.

/** No 0, 1, I, L, O or U: a code read from an email is never mistyped. 30 characters, 16 of them: 78 bits. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const CODE = /^[ABCDEFGHJKMNPQRSTVWXYZ2-9]{16}$/;

/** A new sign-in code as it is shown in the email: four groups of four. */
export function newCode(): string {
  const b = randomBytes(16);
  const s = Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12)}`;
}
/** The code as the database knows it: capitals, no spaces or dashes. Null when it is not a code. */
export function normCode(v: unknown): string | null {
  const s = typeof v === 'string' ? v.slice(0, 40).toUpperCase().replace(/[\s-]/g, '') : '';
  return CODE.test(s) ? s : null;
}
export const sha256Hex = (s: string): string => createHash('sha256').update(s).digest('hex');
/** The hash the database keeps for a code. */
export const codeHash = (code: string): string => sha256Hex(normCode(code) ?? '');
/** A session token: 32 random bytes, 43 base64url characters. Only its SHA-256 is stored. */
export const newSessionToken = (): string => randomBytes(32).toString('base64url');
const BEARER = /^Bearer ([A-Za-z0-9_-]{43})$/;
/** The session token of an Authorization header, or null. */
export const sessionToken = (h: string | null | undefined): string | null => { const m = BEARER.exec((h ?? '').slice(0, 100)); return m ? m[1]! : null; };

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
/** The line at the foot of these emails. */
export const LEGAL_LINE = 'CleanGuys, a brand of Almash Corp, Toronto, Ontario, Canada.';
/** The email that carries a code: the business's own name and colour, and the minutes it works. */
export function codeEmail(o: { business: string; portal: string; accent: string; footer: string; code: string; minutes: number }): { subject: string; html: string; text: string } {
  const subject = `Your ${o.business} ${o.portal} sign-in code`;
  const lines = [`Open the ${o.business} app and type this code to sign in:`, o.code, `The code works once, for ${o.minutes} minutes. If you did not ask for it, you can ignore this email: nobody can sign in without it.`];
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(subject)}</title></head><body style="margin:0;padding:0;background:#f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:${/^#[0-9a-f]{3,8}$/i.test(o.accent) ? o.accent : '#111827'};padding:18px 24px;font:700 20px/1.2 Arial,sans-serif;color:#ffffff">${esc(o.business)}</td></tr>
<tr><td style="padding:24px;font:16px/1.55 Arial,sans-serif;color:#111827"><h1 style="font:700 22px/1.3 Arial,sans-serif;margin:0 0 12px">Sign in to the ${esc(o.portal)}</h1>
<p style="margin:0 0 14px">${esc(lines[0]!)}</p>
<p style="margin:0 0 14px;font:700 26px/1.3 Courier New,monospace;letter-spacing:2px">${esc(o.code)}</p>
<p style="margin:0 0 14px;font-size:14px;color:#4b5563">${esc(lines[2]!)}</p></td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;font:13px/1.5 Arial,sans-serif;color:#6b7280">${esc(o.footer)}</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text: `${lines.join('\n\n')}\n\n--\n${o.footer}\n` };
}
