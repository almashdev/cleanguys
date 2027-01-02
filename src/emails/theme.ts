// The CleanGuys email theme: one layout for every email this business sends. Brand teal, the CleanGuys name, its own
// sender, signature and footer. Table layout and inline styles so it reads the same in every mail app.
// Layout pattern from CarmaCars emails/src (hand-built templates); the look and words are CleanGuys' own.
import { CONTENT_END, CONTENT_START } from '@almash/kit/email';

export interface Brand { name: string; origin: string; phone: string; email: string; legalName: string; address: string; tagline: string;
  /** A partner site's own brand (0038): its name in the header, its colour for the header and buttons, no CleanGuys anywhere. */
  partner?: { color: string; logo?: boolean } }
export const THEME = { teal: '#0EA5A0', tealDark: '#0B7F7B', ink: '#0F172A', body: '#334155', muted: '#64748B', line: '#E2E8F0', mist: '#F1F5F9', paper: '#FFFFFF' } as const;
const FONT = "'DM Sans', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** A button links to our own site only. */
export function safeUrl(url: unknown, brand: Brand): string {
  const u = String(url ?? '');
  if (u.startsWith('/')) return brand.origin + u;
  try { const p = new URL(u); return p.origin === new URL(brand.origin).origin ? p.toString() : brand.origin; } catch { return brand.origin; }
}
export const p = (text: string): string => `<p style="margin:0 0 16px;font:400 16px/1.6 ${FONT};color:${THEME.body};">${text}</p>`;
export const button = (label: string, url: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="border-radius:8px;background:${THEME.teal};"><a href="${esc(url)}" style="display:inline-block;padding:14px 26px;font:700 16px/1 ${FONT};color:#FFFFFF;text-decoration:none;border-radius:8px;">${esc(label)}</a></td></tr></table>`;
export const facts = (rows: Array<[string, string]>): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0 0 20px;border:1px solid ${THEME.line};border-radius:8px;">${rows.map(([k, v], i) =>
    `<tr><td style="padding:10px 14px;font:600 13px/1.4 ${FONT};color:${THEME.muted};width:38%;${i ? `border-top:1px solid ${THEME.line};` : ''}">${esc(k)}</td><td style="padding:10px 14px;font:400 15px/1.4 ${FONT};color:${THEME.ink};${i ? `border-top:1px solid ${THEME.line};` : ''}">${esc(v)}</td></tr>`).join('')}</table>`;

export interface Part { subject: string; preheader: string; heading: string; bodyHtml: string; bodyText: string; kind: 'client' | 'staff' | 'account'; unsubscribeUrl?: string | null;
  /** Where the reader chooses what comes and how often (0240): on a notice they may change, nothing on the others. */
  choicesUrl?: string | null }

export function layout(part: Part, brand: Brand): { subject: string; html: string; text: string } {
  const phone = brand.phone.replace(/\D/g, '').slice(-10);
  const phoneShown = phone.length === 10 ? `(${phone.slice(0, 3)}) ${phone.slice(3, 6)}-${phone.slice(6)}` : brand.phone;
  const legal = [brand.legalName || brand.name, brand.address].filter(Boolean).join(', ');
  const footerLines = part.kind === 'staff'
    ? [`${brand.name} staff notice. Change which notices you get in the staff portal.`]
    : [`${brand.name}: exterior property care across Toronto and the GTA.`, `Questions? Reply to this email${phoneShown ? ` or call ${phoneShown}` : ''}.`, legal];
  const quiet = (label: string, url: string | null | undefined) => (url ? `<a href="${esc(url)}" style="color:${THEME.muted};text-decoration:underline;">${label}</a>` : '');
  const unsub = [quiet('Choose what we send you', part.choicesUrl), quiet('Unsubscribe', part.unsubscribeUrl)].filter(Boolean).join(' | ');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(part.subject)}</title></head>
<body style="margin:0;padding:0;background:${THEME.mist};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(part.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${THEME.mist};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${THEME.paper};border-radius:12px;overflow:hidden;">
<tr><td style="background:${THEME.teal};padding:22px 28px;"><a href="${esc(brand.origin)}" style="font:700 26px/1 'Barlow Condensed', ${FONT};letter-spacing:0.5px;color:#FFFFFF;text-decoration:none;text-transform:uppercase;">Clean<span style="color:${THEME.ink};">Guys</span></a></td></tr>
<tr><td style="padding:32px 28px 12px;">
${CONTENT_START}<h1 style="margin:0 0 18px;font:700 24px/1.25 ${FONT};color:${THEME.ink};">${esc(part.heading)}</h1>
${part.bodyHtml}${CONTENT_END}
${part.kind === 'staff' ? '' : `<p style="margin:8px 0 0;font:400 16px/1.6 ${FONT};color:${THEME.body};">The ${esc(brand.name)} team</p>`}
</td></tr>
<tr><td style="padding:20px 28px 28px;border-top:1px solid ${THEME.line};">
${footerLines.filter(Boolean).map((l) => `<p style="margin:0 0 6px;font:400 13px/1.5 ${FONT};color:${THEME.muted};">${esc(l)}</p>`).join('')}
${unsub ? `<p style="margin:6px 0 0;font:400 13px/1.5 ${FONT};color:${THEME.muted};">${unsub}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  const text = [part.heading, '', part.bodyText.trim(), '', part.kind === 'staff' ? '' : `The ${brand.name} team`, '', ...footerLines.filter(Boolean), part.choicesUrl ? `Choose what we send you: ${part.choicesUrl}` : '', part.unsubscribeUrl ? `Unsubscribe: ${part.unsubscribeUrl}` : ''].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim();
  return { subject: part.subject, html, text };
}
