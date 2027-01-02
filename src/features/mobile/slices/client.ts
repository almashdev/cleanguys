import { postalProblem } from '@/features/quote/postal';
import { CONSENT_TEXT, completeSignature, createSignRequest, signPage } from '@almash/kit/esign';
import { eTransferSteps, isLinkToken, linkTokenHash, newLinkToken, payLinkFacts } from '@almash/kit/payments';
import { cleanLead } from '@almash/kit/track';
import { documents, esignDb } from '@/integrations/esign';
import { payDb } from '@/integrations/payments';
import { THEME } from '@/emails/theme';
import { env } from '@/lib/env';
import { appTokens, tokenClient } from '@/lib/supabase/token';
import { QUOTE_ASKS, QUOTE_SERVICES } from '@/lib/quote-options';
import { quoteExtras, requestMessage, type SetQuote } from '@/server/capture';
import { Refusal, server } from '@/lib/db';
import { createServiceClient } from '@/lib/supabase/server';
import { dateAnswered, INVOICE_STATUS, JOB_STATUS, JOB_STEPS, QUOTE_STATUS } from '@/features/client/labels';
import { choicesFromBody, CLIENT_NOTICE_COPY } from '@/features/notices/choices';
import { QUOTE_COPY } from '@/features/client/quote-copy';
import { learn } from '@/features/learn/server';
import { dollars } from '@/lib/money';
import { paperPdf, type Paper } from '@/server/paper-pdf';
import { addQuotePhoto } from '@/server/quote-photos';
import { deleteMergedSignIns } from '@/server/client';
import { provenSession } from '@/server/almash-login';
import { appDevice } from '@/server/sign-in-device';
import { storeFile } from '@/server/sub';
import type { OwedData } from '@/features/pay/owed';
import { cardsOff, owedList } from '@/server/owed';
import { facts, phoneDisplay, servicePrices } from '@/server/facts';
import { withSignedUrls, signedUrl } from '@/server/legacy-portal';
import { clientIp, rateKey, rateKeyOf } from '@/server/request';
import { bearerToken, type MobileRoute } from '../contract';
import { readBytes } from './crew-read';
import { uploadKey } from '@almash/kit/uploads/server';
import { once, ownerOf, receive, uploadedKeys } from '@/server/uploads';
import { LEGAL_LINE, codeEmail, codeHash, newCode, normCode } from './partner-code';
import { fail, done, received, type MobileCtx, type MobileModule } from '../respond';
import { guideBlocks } from '../guide-blocks';
import { CHANGE_KINDS, UUID_TOKEN, hasInk, obj, readEmail, readStrokes, readTip, str } from '../client-read';

// The client slice of the native app (REQ-094): every page of the site's /account, /quote, /q, /my-request, /pay, /invoice,
// /sign, /review and /tip, as JSON. It calls the same public.server functions the site's pages and actions call, so the
// database enforces every rule exactly as it does on the site; nothing here copies a query. A signed-in route reads the
// verified email from ctx; a link route is open to anyone holding the private link token, as on the site.
const r = (method: 'GET' | 'POST', path: string, auth: MobileRoute['auth'], perMinute: number, what: string, attest?: true): MobileRoute => ({ method, path, auth, perMinute, what, ...(attest ? { attest } : {}) });
/** A signed-out form that only reads, and why it needs no phone check. */
const look = (path: string, perMinute: number, what: string, noAttest: string): MobileRoute => ({ ...r('POST', path, 'public', perMinute, what), noAttest });
export const routes: readonly MobileRoute[] = [
  r('POST', '/auth/email-code', 'public', 5, 'Client: email a one-use sign-in code', true),
  r('POST', '/auth/email-code/finish', 'public', 10, 'Client: the code to a token'),
  r('GET', '/client/quote-options', 'public', 60, 'The quote form: services and the phone number'),
  r('POST', '/client/quote-request', 'public', 5, 'The quote request form (signed out)', true),
  look('/client/estimate', 60, 'The price range for the services and answers in the quote form', 'Read-only: it answers a price range from the published rates and saves nothing'),
  r('GET', '/client/friend/:code', 'public', 30, 'What a friend\'s link gives: the percent off a first job'),
  r('GET', '/client/request/:token', 'public', 60, 'A quote request by its private link'),
  r('POST', '/client/request/:token/photo', 'public', 30, 'Add a photo to a quote request'),
  { ...r('POST', '/client/request/:token/photos', 'public', 60, 'One of several photos for a quote request, sent in the background'), form: true },
  r('GET', '/client/gifts', 'public', 60, 'Gift cards: on sale or not, and the amounts'),
  r('POST', '/client/gifts/buy', 'public', 5, 'Buy a gift card: makes its pay link', true),
  look('/client/gifts/balance', 10, 'What is left on a gift card', 'Read-only: the code is the key, and ten tries an hour stop guessing'),
  r('GET', '/client/partner/:token', 'public', 60, 'A referral partner\'s own page by its private link'),
  r('POST', '/client/partner/:token/company', 'public', 10, 'A crew company finder hands over a company on their own page'),
  r('GET', '/client/quote/:token', 'public', 60, 'A quote by its private link'),
  r('POST', '/client/quote/:token/code', 'public', 20, 'Apply a promo or prize code to a quote'),
  r('POST', '/client/quote/:token/accept', 'public', 20, 'Accept a quote: the date and the terms, then the agreement'),
  r('POST', '/client/quote/:token/decline', 'public', 20, 'Decline a quote'),
  r('POST', '/client/quote/:token/deposit', 'public', 20, 'Start the deposit payment of a quote'),
  r('POST', '/client/quote/:token/gift', 'public', 10, 'Pay with a gift card on a signed quote'),
  r('POST', '/client/invoice/:token/gift', 'public', 10, 'Pay with a gift card on an invoice'),
  r('POST', '/client/quote/:token/again', 'public', 10, 'Ask for a closed quote again'),
  r('POST', '/client/quote/:token/day', 'public', 20, 'Pick a new day for a signed quote whose day has passed'),
  r('GET', '/client/sign/:token', 'public', 60, 'An agreement to sign by its private link'),
  r('POST', '/client/sign/:token', 'public', 20, 'Sign an agreement (drawn or typed)'),
  r('GET', '/client/pay/:token', 'public', 60, 'A pay link: what is due and how to pay'),
  r('POST', '/client/pay/:token/sent', 'public', 20, 'Say that the e-Transfer is sent'),
  r('GET', '/client/invoice/:token', 'public', 60, 'An invoice by its private link'),
  r('GET', '/client/invoice/:token/pdf', 'public', 20, 'The invoice as a PDF'),
  r('POST', '/client/invoice/:token/pay', 'public', 20, 'Start the payment of an invoice'),
  r('GET', '/client/address', 'public', 120, 'Address suggestions while a person types: ?q='),
  r('GET', '/client/call/:token', 'public', 60, 'The page to book, move or cancel a call, by its private link'),
  r('POST', '/client/call/:token', 'public', 20, 'Book or move the call: a time and a phone number'),
  r('POST', '/client/call/:token/cancel', 'public', 20, 'Cancel the call'),
  r('GET', '/client/tip/:token', 'public', 60, 'The tip page by its private link'),
  r('POST', '/client/tip/:token/pay', 'public', 20, 'Start the payment of a tip'),
  r('GET', '/client/review/:token', 'public', 60, 'The review page by its private link'),
  r('POST', '/client/review/:token', 'public', 20, 'Save a review'),
  r('GET', '/client/account', 'client', 120, 'The account: quotes, jobs, invoices, documents, updates, repeat visits'),
  r('GET', '/client/jobs/:id', 'client', 120, 'One of my jobs with its money, photos and messages'),
  r('POST', '/client/jobs/:id/change', 'client', 20, 'Ask to move the date or add hours'),
  r('POST', '/client/jobs/:id/date', 'client', 20, 'Yes or no to a new date we asked for'),
  r('POST', '/client/jobs/:id/cancel', 'client', 10, 'Cancel a job'),
  r('POST', '/client/jobs/:id/contact', 'client', 20, 'Someone else lets the crew in'),
  r('POST', '/client/jobs/:id/rate', 'client', 20, 'Rate a finished job'),
  r('POST', '/client/jobs/:id/again', 'client', 10, 'Book a finished job again: a new quote request with the same work'),
  r('POST', '/client/jobs/:id/problem-photos', 'client', 10, 'Report a problem with a finished job, with photos'),
  { ...r('POST', '/client/jobs/:id/problem-photo', 'client', 60, 'One photo for a problem report, sent in the background before the report'), form: true },
  r('GET', '/client/refer', 'client', 60, 'Send a friend: my link, what it gives and my codes'),
  r('GET', '/client/papers', 'client', 60, 'Every agreement, quote, invoice and receipt'),
  r('GET', '/client/papers/:kind/:id', 'client', 30, 'One quote, invoice or receipt as a PDF'),
  r('POST', '/client/request', 'client', 5, 'Ask for a quote from the account'),
  r('POST', '/client/profile', 'client', 20, 'Save my details'),
  r('GET', '/client/notices', 'client', 60, 'What we send you: each kind by email, text and phone alert'),
  r('POST', '/client/notices', 'client', 20, 'Save what we send you'),
  r('POST', '/client/repeat', 'client', 20, 'Pause, start or stop repeat visits'),
  r('POST', '/client/delete', 'client', 3, 'Delete my account'),
  r('GET', '/client/guide', 'client', 60, 'The client guide'),
  r('POST', '/client/card-off', 'client', 20, 'Take the saved card of repeat invoices off'),
  r('GET', '/client/documents/:id', 'client', 30, 'A signed agreement: a short-lived link to the file')
];

/** The words for statuses, from the module the site's pages read, so the two never differ. */
const labels = { job: JOB_STATUS, quote: QUOTE_STATUS, invoice: INVOICE_STATUS, steps: JOB_STEPS };
const SLOW = 'That is a lot of tries in a short time. Wait a little and try again, or call us.';
const NO_CARDS = 'Card payments are not available right now. Pay by Interac e-Transfer: reply to your email and we will send the details.';
const notFound = (what: string) => fail(`${what} was not found.`, 'not_found', 404);
const bad = (message: string) => fail(message, 'bad_request', 400);

/** Hourly limit per caller on the shared database limiter, as the site's actions do (a salted key, never the address itself). */
async function busy(req: Request, scope: string, max: number, who: string | null = null): Promise<boolean> {
  const key = who ? await rateKeyOf(who) : await rateKey(req.headers);
  if (!key) return false;
  const x = await server<{ ok: boolean }>('rate_check', { key: `${scope}:${key}`, limit: max, window: '1 hour' }).catch(() => ({ ok: true }));
  return !x.ok;
}
const slow = () => fail(SLOW, 'rate', 429);

/** A link opened in this app belongs to CleanGuys: a link made for a partner company's site is not found here, as on the site. */
async function ours(kind: 'quote' | 'invoice' | 'tip' | 'pay' | 'sign', token: string): Promise<boolean> {
  const o = await server<{ site: string | null }>('wl_token_site', kind === 'pay' || kind === 'sign' ? { kind, token_sha256: await linkTokenHash(token).catch(() => '') } : { kind, token }).catch(() => ({ site: null }));
  return !o.site;
}

/** One pay link for a deposit, an invoice or a tip: the database makes it and the app opens the pay screen. Cards are off on the
 *  site, so nothing is made at a card processor; with cards on, the card frame is the provider's own web page, which the app does not show. */
async function payLink(name: 'deposit_begin' | 'invoice_pay_begin' | 'tip_begin' | 'gift_buy_begin', token: string, extra: Record<string, unknown> = {}): Promise<string> {
  if (!cardsOff()) throw new Refusal(NO_CARDS, 'cards');
  const link = newLinkToken();
  await server(name, { ...extra, token, token_sha256: await linkTokenHash(link) });
  return link;
}

const SERVICE = /^[a-z0-9-]{2,60}$/;
const HOMES = ['house', 'townhouse', 'condo', 'commercial'];
const home = (v: unknown) => (HOMES.includes(str(v, 20)) ? str(v, 20) : 'house');
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Who sent this client: a referral partner's six characters or a friend's eight, or nothing. */
const sentBy = (o: Record<string, unknown>) => { const ref = str(o.ref, 12), friend = str(o.friend, 12); return { ref: /^[A-Za-z0-9]{6}$/.test(ref) ? ref : '', friend: /^[A-Za-z0-9]{8}$/.test(friend) ? friend : '' }; };
/** What was paid with a gift card, in the site's words. The code is never written to a log or an answer. */
async function payByGiftCard(req: Request, on: 'quote' | 'invoice', token: string, o: Record<string, unknown>): Promise<Response> {
  if (!UUID_TOKEN.test(token) || !(await ours(on, token))) return notFound(on === 'quote' ? 'That quote' : 'That invoice');
  if (await busy(req, 'gift-code', 10)) return slow();
  const x = await server<{ used_cents: number; left_cents: number }>('gift_use', { on, token, code: str(o.code, 40), amount: str(o.amount, 12) });
  return done({ message: `Paid ${dollars(x.used_cents)} with your gift card. ${x.left_cents ? `${dollars(x.left_cents)} is left on it.` : 'It is used up now.'}` });
}
/** A problem with a finished job, or with one the crew is at work on. The job is asked before any photo is stored, as on the site. */
async function problem(req: Request, email: string, id: string, o: Record<string, unknown>): Promise<Response> {
  if (await busy(req, 'problem', 10, email)) return slow();
  const job = await server<{ report_until: string | null; photos_max: number } | null>('client_job_more', { email, job_id: id });
  if (!job) return notFound('That job');
  if (Array.isArray(o.uploads)) {
    // the photos went ahead by themselves; this names them. Sent twice it is one report
    const owner = ownerOf.client(email);
    return done(await once(uploadKey(req.headers), owner, 'problem-save', async () => {
      const photo_keys = await uploadedKeys(owner, 'problem-photo', id, o.uploads, job.photos_max);
      return { ok: true, message: (await server<{ message: string }>('client_problem_add', { email, job_id: id, kind: str(o.kind, 20), body: str(o.body, 2000), photo_keys })).message };
    }));
  }
  const kind = str(o.kind, 20), body = str(o.body, 2000), photos = Array.isArray(o.photos) ? o.photos : [];
  if (photos.length > job.photos_max) return bad(`Add up to ${job.photos_max} photos.`);
  const keys: string[] = [];
  if (job.report_until && kind && body.length >= 10) for (const x of photos) {
    const bytes = readBytes(x);
    if (!bytes) return bad('That photo could not be read. Take it again.');
    const saved = await storeFile(new File([bytes as BlobPart], 'photo'), `evidence/${id}`, 'photo');
    if (!saved.ok) return bad(saved.message);
    keys.push(saved.key);
  }
  return done({ message: (await server<{ message: string }>('client_problem_add', { email, job_id: id, kind, body, photo_keys: keys })).message });
}
/** The quote request, signed out: the same cleaning and the same database function as the site's form. The site's bot check is a
 *  web widget the app cannot show; this `attest` route passed the phone check instead, then the route's per-minute limit, an
 *  hourly limit and the database's own limit apply. */
async function publicQuote(req: Request, body: unknown): Promise<Response> {
  const o = obj(body);
  const cleaned = cleanLead({ name: o.name, email: o.email, phone: o.phone, message: o.message, source: 'app', form: 'quote', consent_marketing: o.consent_marketing === true, brand: env.slug });
  if (!cleaned.ok) return bad(cleaned.message);
  const l = cleaned.lead; const extras = quoteExtras(o); const service = extras.services[0] ?? '';
  if (!extras.services.length || !extras.services.every((s) => SERVICE.test(s))) return bad('Choose a service so we know what to quote.');
  const date = str(o.preferred_date, 10);
  if (date && !DAY.test(date)) return bad('Choose a day.');
  const postal = postalProblem(o.postal); if (postal) return bad(postal);
  if (await busy(req, 'app-quote', 10)) return slow();
  try {
    const x = await server<{ number: string; token: string; in_service_area: boolean | null; quote: SetQuote | null }>('submit_quote_request', {
      name: l.name, email: l.email, phone: l.phone, message: l.message, consent_marketing: l.consent_marketing, form: 'quote', service, ...extras, ...sentBy(o),
      property_type: home(o.property_type), address: str(o.address, 200), city: str(o.city, 80), postal: str(o.postal, 10), preferred_date: date, path: '/app', visitor: null, rate_key: await rateKey(req.headers) });
    return done({ number: x.number, token: x.token, in_service_area: x.in_service_area ?? null, quote: x.quote, message: requestMessage(x) });
  } catch (e) { return e instanceof Refusal ? fail(e.message, 'refused', 422) : fail('Something went wrong and nothing was saved. Check your connection and try again, or call us.', 'refused', 500); }
}

async function sign(ctx: MobileCtx, token: string): Promise<Response> {
  if (!isLinkToken(token) || !(await ours('sign', token))) return notFound('That signing link');
  if (await busy(ctx.req, 'sign', 20)) return slow();
  const o = obj(ctx.body);
  const strokes = o.strokes === undefined || o.strokes === null ? null : readStrokes(o.strokes);
  if (o.strokes !== undefined && o.strokes !== null && (!strokes || !hasInk(strokes))) return bad('Draw your signature to continue.');
  const f = await signPage(esignDb, token).catch(() => null);
  if (!f || f.status !== 'open') return fail('This signing link is no longer open. Start again from your quote.', 'refused', 422);
  let drawnKey: string | null = null;
  if (strokes) {
    // the strokes are kept with the signature's evidence, in the same private store as the signed copy
    drawnKey = `signatures/${(await linkTokenHash(token)).slice(0, 24)}-${Date.now()}.json`;
    try { await documents().put(drawnKey, new TextEncoder().encode(JSON.stringify({ strokes, width: 1000, height: 400 })), 'application/json'); } catch { return fail('The signature did not save. Try again.', 'refused', 500); }
  }
  const x = await completeSignature(esignDb, token, f, { method: strokes ? 'drawn' : 'typed', drawnKey, signedName: str(o.signed_name, 200), consent: o.consent === true, contentSha256: str(o.content, 100),
    ip: clientIp(ctx.req.headers), userAgent: (ctx.req.headers.get('user-agent') ?? '').slice(0, 300) });
  return x.ok ? done({ signed: true }) : fail(x.message, 'refused', 422);
}

async function jobAnswer(ctx: MobileCtx, fn: () => Promise<unknown>, ok: string): Promise<Response> {
  await fn();
  return done({ message: ok });
}

async function handle(ctx: MobileCtx): Promise<Response> {
  const { req, route, params, body, email } = ctx;
  const o = obj(body);
  const token = params.token ?? '';
  const id = params.id ?? '';
  const mine = email as string;
  switch (`${route.method} ${route.path}`) {
    // ------------------------------------------------------------------ the account's sign-in: the website emails a link, the app a code
    case 'POST /auth/email-code': {
      const e = readEmail(body); if (!e) return bad('Enter your email address.');
      if (!tokenClient()) return fail('Sign-in is not available right now.', 'refused', 503);
      const code = newCode();
      const m = codeEmail({ business: 'CleanGuys', portal: 'account', accent: THEME.teal, footer: LEGAL_LINE, code, minutes: 15 });
      await server('client_login_begin', { email: e, token_sha256: codeHash(code), subject: m.subject, html: m.html, text: m.text, rate_key: await rateKey(req.headers) });
      return done({ message: `We sent a sign-in code to ${e}. It works once, for 15 minutes.` });
    }
    case 'POST /auth/email-code/finish': {
      const code = normCode(o.code); if (!code) return bad('That code does not look right. It has 16 letters and numbers.');
      const s = tokenClient(); if (!s) return fail('Sign-in is not available right now.', 'refused', 503);
      const x = await server<{ email: string }>('client_login_finish', { token_sha256: codeHash(code) }).catch((e) => { if (e instanceof Refusal) return null; throw e; });
      if (!x) return fail('That code was used or has expired. Ask for a new one.', 'auth', 401);
      const opened = await provenSession(x.email, s, appDevice(o.device));
      if (opened.ok && opened.session) return done(appTokens(opened.session));
      if (!opened.ok && opened.reason === 'closed') return fail('This account is closed. Call us if that is not right.', 'refused', 403);
      return fail('Sign-in is not available right now. Ask for a new code in a few minutes.', 'refused', 503);
    }

    // ------------------------------------------------------------------ the quote form and the request's status
    case 'GET /client/quote-options': {
      const f = await facts();
      const from = await servicePrices();
      return done({ services: QUOTE_SERVICES.map((s) => ({ ...s, ...(from[s.slug] ? { from: from[s.slug] } : {}) })), asks: QUOTE_ASKS, copy: QUOTE_COPY, photos_max: f.quote_photos_max, phone: f.support_phone, phone_display: phoneDisplay(f.support_phone) });
    }
    case 'POST /client/quote-request': return publicQuote(req, body);
    case 'POST /client/estimate': {
      const x = quoteExtras(o); const services = x.services.filter((s) => SERVICE.test(s));
      return done({ estimate: services.length ? await server('quote_estimate', { services, details: x.details, property_type: home(o.property_type), rate_key: await rateKey(req.headers) }).catch(() => null) : null });
    }
    case 'GET /client/friend/:code': return done(/^[A-Za-z0-9]{8}$/.test(params.code ?? '') ? await server('refer_offer', { code: params.code }).catch(() => null) : null);
    case 'POST /client/request/:token/photo': {
      const bytes = readBytes(o.data);
      if (!bytes) return bad('That photo could not be read. Take it again.');
      const x = await addQuotePhoto(token, new File([bytes as BlobPart], 'photo'), req.headers);
      return x.ok ? done({ photos: x.photos, message: 'Photo added.' }) : fail(x.message, 'refused', 422);
    }
    case 'POST /client/request/:token/photos': {
      const x = await addQuotePhoto(token, o.file, req.headers);
      return x.ok ? done({ photos: x.photos }) : fail(x.message, 'refused', x.again ? 503 : 422);
    }

    // ------------------------------------------------------------------ gift cards and referral partners
    case 'GET /client/gifts': return done(await server('gift_shop'));
    case 'POST /client/gifts/buy': {
      if (await busy(req, 'gift-buy', 10)) return slow();
      if (!cardsOff()) return fail('Card payments are not available right now. Try again in a moment.', 'refused', 422);
      return done({ pay_token: await payLink('gift_buy_begin', '', { amount: str(o.amount, 12), buyer_name: str(o.buyer_name, 120), buyer_email: str(o.buyer_email, 200), to_name: str(o.to_name, 120), to_email: str(o.to_email, 200), message: str(o.message, 400), send_on: str(o.send_on, 10) }) });
    }
    case 'POST /client/gifts/balance': {
      if (await busy(req, 'gift-code', 10)) return slow();
      const x = await server<{ balance_cents: number }>('gift_balance', { code: str(o.code, 40) });
      return done({ message: x.balance_cents ? `This gift card holds ${dollars(x.balance_cents)}. It never expires.` : 'This gift card is used up.' });
    }
    case 'POST /client/quote/:token/gift': return payByGiftCard(req, 'quote', token, o);
    case 'POST /client/invoice/:token/gift': return payByGiftCard(req, 'invoice', token, o);
    case 'GET /client/partner/:token': {
      const v = UUID_TOKEN.test(token) ? await server('referral_view', { token }) : null;
      return v ? done(v) : notFound('That page');
    }
    case 'POST /client/partner/:token/company': {
      if (!UUID_TOKEN.test(token)) return notFound('That page');
      if (await busy(req, 'crew_lead', 20)) return slow();
      await server('crew_lead_add', { token, company: str(o.company, 120), contact: str(o.contact, 120), email: str(o.email, 200), phone: str(o.phone, 40), city: str(o.city, 80), note: str(o.note, 1001), agreed: o.agreed === true ? 'on' : '' });
      return done({ message: 'Thank you. We call them next, and your list shows where it stands.' });
    }
    case 'GET /client/request/:token': {
      if (!UUID_TOKEN.test(token)) return notFound('That request');
      const v = await server('my_request', { token });
      return v ? done(v) : notFound('That request');
    }

    // ------------------------------------------------------------------ the quote
    case 'GET /client/quote/:token': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      const q = await server('quote_view', { token });
      return q ? done(q) : notFound('That quote');
    }
    case 'POST /client/quote/:token/code': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      if (await busy(req, 'code', 10)) return slow();
      await server('quote_code', { token, code: str(o.code, 20) });
      return done({ message: 'Code applied. Your new total is shown above.' });
    }
    case 'POST /client/quote/:token/accept': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      if (await busy(req, 'accept', 30)) return slow();
      const b = await server<{ number: string; party_id: string; signer_name: string; signer_email: string; fields: Record<string, string | number>; site_id: string | null; company: string | null }>('quote_accept_begin',
        { token, date: str(o.date, 10), terms: o.terms === true });
      const x = await createSignRequest(esignDb, { kind: b.site_id ? 'partner_service_agreement' : 'service_agreement', subject: `quote:${b.number}`, partyId: b.party_id, signerName: b.signer_name, signerEmail: b.signer_email,
        fields: b.fields, expiresIn: '2 days', footer: `${b.site_id ? b.company ?? 'Service' : 'CleanGuys'} quote ${b.number}` });
      await server('quote_sign_link', { token, sign_request_id: x.id });
      return done({ sign_token: x.token });
    }
    case 'POST /client/quote/:token/decline': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      if (await busy(req, 'decline', 10)) return slow();
      await server('quote_decline', { token, reason: str(o.reason, 500) });
      return done({ message: 'Thanks for letting us know. Your quote is closed, and you can ask for a new one any time.' });
    }
    case 'POST /client/quote/:token/deposit': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      if (await busy(req, 'pay', 20)) return slow();
      return done({ pay_token: await payLink('deposit_begin', token) });
    }
    case 'POST /client/quote/:token/again': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      if (await busy(req, 'quote-again', 10)) return slow();
      await server('quote_again', { token });
      return done({ message: 'Asked. We send a fresh quote by email within one business day.' });
    }
    case 'POST /client/quote/:token/day': {
      if (!UUID_TOKEN.test(token) || !(await ours('quote', token))) return notFound('That quote');
      if (await busy(req, 'accept', 30)) return slow();
      await server('quote_day', { token, date: str(o.date, 10) });
      return done({ message: 'Saved. Now pay the deposit to book it.' });
    }

    // ------------------------------------------------------------------ the agreement
    case 'GET /client/sign/:token': {
      if (!isLinkToken(token) || !(await ours('sign', token))) return notFound('That signing link');
      const f = await signPage(esignDb, token).catch(() => null);
      if (!f) return notFound('That signing link');
      const [first, ...rest] = f.blocks[0]?.t === 'title' ? f.blocks : [{ t: 'title' as const, text: f.agreement.title }, ...f.blocks];
      return done({ title: first!.text, blocks: rest, version: f.agreement.version, status: f.status, signer_name: f.signer_name, subject: f.subject, content_sha256: f.content_sha256, consent_text: CONSENT_TEXT });
    }
    case 'POST /client/sign/:token': return sign(ctx, token);

    // ------------------------------------------------------------------ pay, invoice, tip, review
    case 'GET /client/pay/:token': {
      if (!isLinkToken(token) || !(await ours('pay', token))) return notFound('That payment link');
      const f = await payLinkFacts(payDb, token);
      if (!f) return notFound('That payment link');
      const v = await server<{ reference: string; reason: string | null; amount_cents: number; what: 'deposit' | 'invoice' | 'tip' | 'gift' | null; service: string; job_number: string | null; told: boolean } | null>('pay_view', { token_sha256: await linkTokenHash(token) });
      if (!v) return notFound('That payment link');
      const fx = await facts();
      const steps = eTransferSteps({ email: fx.etransfer_email, reference: v.job_number ?? v.reference, amountCents: v.amount_cents });
      return done({ status: f.status, what: v.what, reason: v.reason, reference: v.reference, job_number: v.job_number, amount_cents: v.amount_cents, told: v.told, cards_off: cardsOff(),
        etransfer: steps ? { email: steps.email, message: steps.message, amount: steps.amount, steps: steps.steps } : null, support_email: fx.support_email });
    }
    case 'POST /client/pay/:token/sent': {
      if (!isLinkToken(token) || !(await ours('pay', token))) return notFound('That payment link');
      if (await busy(req, 'pay', 20)) return slow();
      await server('etransfer_sent', { token_sha256: await linkTokenHash(token) });
      return done({ message: 'Thank you. We check the bank and email you a receipt.' });
    }
    case 'GET /client/invoice/:token': {
      if (!UUID_TOKEN.test(token) || !(await ours('invoice', token))) return notFound('That invoice');
      const i = await server<Record<string, unknown> | null>('invoice_view', { token });
      return i ? done(cardsOff() ? { ...i, card_offer: null } : i) : notFound('That invoice');
    }
    case 'GET /client/invoice/:token/pdf': {
      if (!UUID_TOKEN.test(token) || !(await ours('invoice', token))) return notFound('That invoice');
      const i = await server<Paper | null>('invoice_paper', { token });
      return i ? done({ type: 'application/pdf', name: `cleanguys-invoice-${i.number}.pdf`, data: Buffer.from(await paperPdf(i)).toString('base64') }) : notFound('That invoice');
    }
    case 'POST /client/invoice/:token/pay': {
      if (!UUID_TOKEN.test(token) || !(await ours('invoice', token))) return notFound('That invoice');
      if (await busy(req, 'pay', 20)) return slow();
      return done({ pay_token: await payLink('invoice_pay_begin', token, { ...readTip(body), ...(o.save_card === true ? { save_card: true } : {}) }) });
    }
    case 'GET /client/address': {
      const q = str(new URL(req.url).searchParams.get('q'), 120);
      return done(q.length < 4 ? { items: [] } : await server('address_suggest', { q, rate_key: await rateKey(req.headers) }).catch(() => ({ items: [] })));
    }
    case 'GET /client/call/:token': {
      const c = UUID_TOKEN.test(token) ? await server('meeting_page', { token }) : null;
      return c ? done(c) : notFound('That call link');
    }
    case 'POST /client/call/:token':
    case 'POST /client/call/:token/cancel': {
      if (!UUID_TOKEN.test(token)) return notFound('That call link');
      if (await busy(req, 'call', 30)) return slow();
      if (ctx.route.path.endsWith('/cancel')) { await server('meeting_cancel', { token }); return done({ message: 'The call is cancelled.' }); }
      const b = await server<{ when: string }>('meeting_book', { token, at: str(o.at, 40), phone: str(o.phone, 30), topic: str(o.topic, 500) });
      return done({ message: `We call you on ${b.when} The details are in your email.` });
    }
    case 'GET /client/tip/:token': {
      if (!UUID_TOKEN.test(token) || !(await ours('tip', token))) return notFound('That tip link');
      const t = await server('tip_page', { token });
      return t ? done(t) : notFound('That tip link');
    }
    case 'POST /client/tip/:token/pay': {
      if (!UUID_TOKEN.test(token) || !(await ours('tip', token))) return notFound('That tip link');
      const tip = readTip(body);
      if (!tip.tip && !tip.tip_pct) return bad('Choose a tip or type an amount.');
      if (await busy(req, 'tip', 20)) return slow();
      return done({ pay_token: await payLink('tip_begin', token, { ...tip, from: o.from === 'account' ? 'account' : 'link' }) });
    }
    case 'GET /client/review/:token': {
      if (!UUID_TOKEN.test(token)) return notFound('That review link');
      const [v, fx] = await Promise.all([server<{ missing?: boolean }>('review_view', { token }), facts()]);
      return !v || v.missing ? notFound('That review link') : done({ ...v, google_url: fx.reviews_google_url || null });
    }
    case 'POST /client/review/:token': {
      const stars = str(o.stars, 2);
      if (!UUID_TOKEN.test(token)) return fail('This link is not valid any more. Ask us for a new one.', 'not_found', 404);
      if (!/^[1-5]$/.test(stars)) return bad('Choose from 1 to 5 stars.');
      if (await busy(req, 'review', 20)) return slow();
      await server('review_save', { token, stars, note: str(o.note, 1000) });
      return done({ message: 'Thank you. Your review is saved.' });
    }

    // ------------------------------------------------------------------ the signed-in account
    case 'GET /client/account': {
      const x = await server<Record<string, unknown> & { owed?: OwedData[] }>('client_account', { email: mine });
      return done({ ...x, owed: await owedList(x.owed), labels });
    }
    case 'GET /client/jobs/:id': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      const [j, more] = await Promise.all([server<{ photos: Array<{ id: string; type: string; url: string | null; storage_key: string | null }>; ics_token: string | null; owed?: OwedData[] } | null>('client_job', { email: mine, id }),
        server('client_job_more', { email: mine, job_id: id }).catch(() => null)]);
      if (!j) return notFound('That job');
      const photos = await withSignedUrls(j.photos).catch(() => []);
      return done({ ...j, owed: await owedList(j.owed), more, photos: photos.map((p) => ({ id: p.id, type: p.type, url: p.url })), labels, ics_url: j.ics_token ? `${env.siteOrigin}/api/job-ics/${j.ics_token}` : null });
    }
    case 'POST /client/jobs/:id/change': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      const kind = str(o.kind, 20);
      if (!(CHANGE_KINDS as readonly string[]).includes(kind)) return bad('Choose what to change.');
      return jobAnswer(ctx, () => server('job_change_ask', { email: mine, job_id: id, kind, date: str(o.date, 10), hours: str(o.hours, 3), note: str(o.note, 500), anyway: o.anyway === true ? '1' : '' }), 'Request sent. Our dispatch team answers by email within one business day.');
    }
    case 'POST /client/jobs/:id/date': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      if (typeof o.accept !== 'boolean' || !UUID_TOKEN.test(str(o.id, 40))) return bad('Say yes or no to the new date.');
      const r = await server<{ status?: string } | null>('job_date_answer', { email: mine, job_id: id, id: str(o.id, 40), accept: o.accept, note: str(o.note, 500) });
      return done({ message: dateAnswered(r?.status) });
    }
    // the nearest days the crew is free, when the asked day is taken
    case 'POST /client/jobs/:id/free-days': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      return done(await server('client_free_days', { email: mine, id, date: str(o.date, 10) }));
    }
    case 'POST /client/jobs/:id/cancel': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      if (o.confirm !== true) return bad('Tick the box to confirm the cancellation terms.');
      return jobAnswer(ctx, () => server('job_cancel_client', { email: mine, job_id: id, confirm_fee_cents: Number(o.fee ?? -1), reason: str(o.reason, 300) }), 'Your job is cancelled. The details are on their way by email.');
    }
    case 'POST /client/jobs/:id/contact': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      return jobAnswer(ctx, () => server('client_contact_save', { email: mine, job_id: id, name: str(o.name, 120), phone: str(o.phone, 30) }), 'Saved. The crew sees this contact on the day.');
    }
    case 'POST /client/jobs/:id/rate': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      return jobAnswer(ctx, () => server('client_rate_job', { email: mine, job_id: id, stars: str(o.stars, 2), note: str(o.note, 1000) }), 'Thank you. Your rating is saved.');
    }
    case 'POST /client/jobs/:id/again': {
      if (!UUID_TOKEN.test(id)) return notFound('That job');
      const x = await server<{ number: string; again?: boolean }>('client_book_again', { email: mine, job_id: id, rate_key: (await rateKey(req.headers)) ?? '' });
      return done({ message: x.again ? `We already have your request ${x.number}. Your quote comes by email.` : `Request ${x.number} sent. Your quote comes by email within one business day.` });
    }
    case 'POST /client/jobs/:id/problem-photos': return UUID_TOKEN.test(id) ? problem(req, mine, id, o) : notFound('That job');
    case 'POST /client/jobs/:id/problem-photo': {
      const job = UUID_TOKEN.test(id) ? await server<{ report_until: string | null } | null>('client_job_more', { email: mine, job_id: id }) : null;
      if (!job?.report_until) return fail('A problem with this job cannot be reported here any more. Call us.', 'refused', 422);
      return received(await receive({ headers: req.headers, owner: ownerOf.client(mine), place: 'problem-photo', file: o.file, rule: 'photo', prefix: `evidence/${id}`, about: id, perHour: 60 }));
    }
    case 'GET /client/refer': return done(await server('client_refer', { email: mine }));
    case 'GET /client/papers': return done({ papers: await server('client_papers', { email: mine }), labels });
    case 'GET /client/papers/:kind/:id': {
      const kind = params.kind ?? '';
      const p = ['quote', 'invoice', 'receipt'].includes(kind) && UUID_TOKEN.test(id) ? await server<Paper | null>('client_paper', { email: mine, kind, id }) : null;
      if (!p) return notFound('That document');
      return done({ filename: `cleanguys-${p.kind}-${p.number.replace(/[^A-Za-z0-9-]/g, '')}.pdf`, data: Buffer.from(await paperPdf(p)).toString('base64') });
    }
    case 'POST /client/request': {
      const extras = quoteExtras(o); const services = extras.services.map((s) => s.replace(/_/g, '-')); const service = services[0] ?? '';
      if (!services.length || !services.every((s) => SERVICE.test(s))) return bad('Choose a service so we know what to quote.');
      if (str(o.address, 200).length < 5) return bad('Enter the street address of the property.');
      const date = str(o.preferred_date, 10);
      if (date && !DAY.test(date)) return bad('Choose a day.');
      const postal = postalProblem(o.postal); if (postal) return bad(postal);
      const me = await server<{ customer: { name: string | null; phone: string | null } | null }>('client_account', { email: mine });
      const x = await server<{ number: string; token: string; quote: SetQuote | null }>('submit_quote_request', { service, ...extras, services, property_type: home(o.property_type), postal: str(o.postal, 10), email: mine, name: me.customer?.name ?? '', phone: me.customer?.phone ?? '', address: str(o.address, 200), city: str(o.city, 80), preferred_date: date,
        message: str(o.notes, 2000), path: '/account/request', source: 'account', verified: true, rate_key: (await rateKey(req.headers)) ?? '' });
      return done({ number: x.number, token: x.token, quote: x.quote, message: requestMessage(x) });
    }
    case 'POST /client/profile': return jobAnswer(ctx, () => server('client_profile_save', { email: mine, name: str(o.name, 120), phone: str(o.phone, 30), address: str(o.address, 200), city: str(o.city, 80), texts_on: o.texts_on === true, ...(typeof o.birthday === 'string' ? { birthday: str(o.birthday, 10) } : {}) }), 'Saved.');
    case 'GET /client/notices': return done({ choices: await server('client_notices', { email: mine }), copy: CLIENT_NOTICE_COPY });
    case 'POST /client/notices': return done({ choices: (await server<{ choices: unknown }>('client_notices_save', { email: mine, choices: choicesFromBody(ctx.body) })).choices, copy: CLIENT_NOTICE_COPY });
    case 'POST /client/repeat': return jobAnswer(ctx, () => server('client_series_set', { email: mine, id: str(o.id, 40), status: str(o.status, 12), reason: str(o.reason, 300) }), 'Saved. Our dispatch team was told.');
    case 'POST /client/delete': {
      if (str(o.confirm, 20).toLowerCase() !== 'delete') return bad('Type DELETE to confirm.');
      const t = bearerToken(req.headers.get('authorization'), 'client'); const s = tokenClient();
      const user = t && s ? (await s.auth.getUser(t)).data.user : null;
      if (!user) return fail('Sign in again to continue.', 'auth', 401);
      const gone = await server<{ also?: string[] } | null>('client_delete', { email: mine });
      await deleteMergedSignIns(gone?.also?.filter((x) => x !== mine.toLowerCase()));
      // the sign-in itself is removed, as the site does after the details are cleared
      await createServiceClient().auth.admin.deleteUser(user.id).catch(() => undefined);
      return done({ message: 'Your account is deleted.' });
    }
    case 'GET /client/guide': {
      const g = await learn.publicGuide('customer').catch(() => null);
      if (!g) return done({ guide: null });
      return done({ guide: { title: g.title, blurb: g.blurb, site: env.siteOrigin, sections: g.sections.map((s) => ({ slug: s.slug, title: s.title, blurb: s.blurb, blocks: guideBlocks(s.html) })) } });
    }
    case 'POST /client/card-off': return jobAnswer(ctx, () => server('client_card_off', { email: mine, id: str(o.id, 40) }), 'Your card is off. You pay each invoice yourself from now on.');
    case 'GET /client/documents/:id': {
      if (!UUID_TOKEN.test(id)) return notFound('That document');
      const d = await server<{ storage_key: string; filename: string } | null>('client_document', { email: mine, id });
      const url = d ? await signedUrl(d.storage_key).catch(() => null) : null;
      return d && url ? done({ url, filename: d.filename }) : notFound('That document');
    }
  }
  return fail('Not found.', 'not_found', 404);
}

export const mobileModule: MobileModule = { routes, handle };
