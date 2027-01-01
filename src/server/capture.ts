import { postalProblem } from '@/features/quote/postal';
import 'server-only';
import { cleanLead, pageField } from '@almash/kit/track';
import { rangeText } from '@/lib/quote-options';
import { isHuman } from '@/server/human';
import { env } from '@/lib/env';
import { Refusal, server } from '@/lib/db';
import { clientEmail } from './client';
import { rateKey } from './request';

// The one path every public form takes into leads. Input is cleaned here, then one database call does the rest
// (the rules are checked again there). A refusal comes back in plain words with the field it is about.
export interface FormResult { ok: boolean; message: string; field?: string; number?: string; token?: string; inServiceArea?: boolean | null; area?: string | null; service?: string; quote?: SetQuote | null }
/** The quote of a request whose services all have a set price: it is already in the client's email (0210). The token is there only
 *  for a signed-in client or an email we do not know yet; for any other the link in the email is the only way in. */
export interface SetQuote { token?: string; total_cents?: number }
/** What a sent quote request answers, for the site and the app. */
export const requestMessage = (r: { in_service_area?: boolean | null; quote?: SetQuote | null }): string => r.quote?.token && r.quote.total_cents !== undefined
  ? `Your price is ${rangeText(r.quote.total_cents, r.quote.total_cents)}, tax included. Pick your day and sign, and we show up.`
  : r.quote
  ? 'Your quote is in your email. Open it to pick your day and sign, and we show up.'
  : r.in_service_area === false
    ? 'Thanks. That address is outside the area our crews cover today. We saved your request and will contact you if we can help.'
    : 'Thanks. We got your request and will send your quote within one business day.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (v: unknown, n: number): string => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** The services of a quote form: the list when it is sent, else the one service an older caller sends. */
export const servicesOf = (body: Record<string, unknown>): string[] => {
  const list = Array.isArray(body.services) ? body.services.map((s) => str(s, 60)).filter(Boolean).slice(0, 30) : [];
  return list.length ? [...new Set(list)] : [str(body.service, 60)].filter(Boolean);
};
/** What a quote request may carry beside the contact details; the database keeps only the answers its services ask for. */
export const quoteExtras = (body: Record<string, unknown>) => {
  const d = body.details && typeof body.details === 'object' && !Array.isArray(body.details) ? (body.details as Record<string, unknown>) : {};
  return { services: servicesOf(body), details: Object.fromEntries(['storeys', 'property', 'yard', 'driveway', 'load'].flatMap((k) => (str(d[k], 10) ? [[k, str(d[k], 10)]] : []))), access_notes: str(body.access_notes, 500) };
};

export async function captureForm(kind: 'quote' | 'contact', body: Record<string, unknown>, headers: Headers, opts: { signedIn?: boolean; appForm?: boolean } = {}): Promise<FormResult> {
  // a filled honeypot is a script: answer as if it worked and save nothing
  if (str(body.company_website, 200)) return { ok: true, message: 'Thanks. We got your request.' };
  // Turnstile is skipped only on the server's word, never the form body's: `signedIn` when the app API checked a client's
  // sign-in (/bookings); `appForm` when the app API passed the phone check of an `attest` route (src/server/attest.ts)
  const human = opts.signedIn === true || opts.appForm === true || await isHuman(str(body.turnstile, 2048), headers);
  if (!human) return { ok: false, field: 'check', message: 'We could not confirm the security check. Reload the page and try again.' };
  // from a seasonal reminder's link: no email or phone typed means the ones we have (they are never shown on the page)
  const again = str(body.again, 40);
  const onFile = kind === 'quote' && UUID.test(again) && !str(body.email, 200) && !str(body.phone, 40)
    ? await server<{ email?: string; phone?: string } | null>('again_contact', { token: again }).catch(() => null) : null;
  const cleaned = cleanLead({ name: body.name, email: onFile?.email ?? body.email, phone: onFile?.phone ?? body.phone, message: body.message, source: 'website', form: kind, consent_marketing: body.consent_marketing === true, brand: env.slug });
  if (!cleaned.ok) return { ok: false, field: cleaned.field === 'contact' ? 'email' : cleaned.field, message: cleaned.message };
  const l = cleaned.lead;
  if (kind === 'quote' && !servicesOf(body).length) return { ok: false, field: 'service', message: 'Choose a service so we know what to quote.' };
  const postal = postalProblem(body.postal); if (postal) return { ok: false, field: 'postal', message: postal };
  const p = {
    name: l.name, email: l.email, phone: l.phone, message: l.message, consent_marketing: l.consent_marketing, form: kind,
    service: str(body.service, 60), ...(kind === 'quote' ? quoteExtras(body) : {}), property_type: str(body.property_type, 20), address: str(body.address, 200), city: str(body.city, 80), postal: str(body.postal, 10),
    preferred_date: str(body.preferred_date, 10), path: pageField(body.path) ?? '', visitor: UUID.test(str(body.visitor, 40)) ? str(body.visitor, 40) : null,
    friend: /^[A-Za-z0-9]{8}$/.test(str(body.friend, 8)) ? str(body.friend, 8) : '', rate_key: await rateKey(headers), ref: str(body.ref, 12),
    // a signed-in client using their own address: the page may open their quote at once
    verified: !!l.email && (opts.signedIn === true || (await clientEmail().catch(() => null))?.toLowerCase() === l.email.toLowerCase())
  };
  try {
    if (kind === 'contact') {
      await server('submit_contact', p);
      return { ok: true, message: 'Thanks. We got your message and will reply within one business day.' };
    }
    const r = await server<{ number: string; token: string; in_service_area: boolean | null; area: string | null; service: string; quote: SetQuote | null }>('submit_quote_request', p);
    return { ok: true, number: r.number, token: r.token, inServiceArea: r.in_service_area, area: r.area, service: r.service, quote: r.quote, message: requestMessage(r) };
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, message: e.message };
    return { ok: false, message: 'Something went wrong and nothing was saved. Check your connection and try again, or call us.' };
  }
}
