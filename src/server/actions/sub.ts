'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createSignRequest } from '@almash/kit/esign';
import { connectOnboarding } from '@almash/kit/payments';
import { verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { server, showable } from '@/lib/db';
import { esignDb } from '@/integrations/esign';
import { payDb, payments, paymentsReady } from '@/integrations/payments';
import { domainEventFromFacts } from '@/integrations/subscriptions/core';
import { subscriptions } from '@/integrations/subscriptions';
import { domainPointsAtSite } from '@/server/domain';
import { clientIp, rateKey } from '@/server/request';
import { headers } from 'next/headers';
import { clearSubCookie, newToken, setSubCookie, storeFile, subCall, subSession, tokenHash } from '@/server/sub';

// What a subcontractor company does: apply, sign in, onboard, answer offers and run the job day. Each action passes
// the form to one database call with the session's hash; the database checks the company and every rule.
export interface SubState { ok: boolean; message: string }
const str = (f: FormData, k: string, n = 300) => String(f.get(k) ?? '').trim().slice(0, n);
const all = (f: FormData, k: string) => f.getAll(k).map(String).filter((x) => /^[a-z0-9-]{2,60}$/.test(x));
async function run(name: Parameters<typeof subCall>[0], p: Record<string, unknown>, done: string, paths: string[]): Promise<SubState> {
  try { await subCall(name, p); } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  for (const x of paths) revalidatePath(x);
  return { ok: true, message: done };
}
const isRedirect = (e: unknown) => typeof e === 'object' && e !== null && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_REDIRECT');

// ------------------------------------------------------------------ the public application
export async function applySub(_: SubState, f: FormData): Promise<SubState> {
  if (str(f, 'company_website')) return { ok: true, message: 'Thanks. We got your application.' };
  const h = await headers();
  const human = await verifyTurnstile({ secret: env.turnstileSecret, token: str(f, 'turnstile', 2048), ip: clientIp(h), allowMissingSecret: !env.isProd || env.appEnv !== 'production' });
  if (!human) return { ok: false, message: 'We could not confirm the security check. Reload the page and try again.' };
  try {
    await server('sub_apply', { company: str(f, 'company', 120), contact: str(f, 'contact', 120), email: str(f, 'email', 200), phone: str(f, 'phone', 40), services: all(f, 'services'),
      areas: all(f, 'areas'), years: str(f, 'years', 3), crew_size: str(f, 'crew_size', 4), about: str(f, 'about', 1000), rate_key: await rateKey(h),
      from: str(f, 'from', 40), referrer: str(f, 'referrer', 300), utm: utmOf(str(f, 'utm', 400)) });
  } catch (e) { return { ok: false, message: showable(e) }; }
  return { ok: true, message: 'Thanks. We got your application and reply within two business days. Check your email for the receipt.' };
}

/** The tracked link's tags as an object (source, medium, campaign only). */
function utmOf(raw: string): Record<string, string> {
  try { const o = JSON.parse(raw || '{}') as Record<string, unknown>; return Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign'].filter((k) => typeof o[k] === 'string').map((k) => [k, String(o[k]).slice(0, 80)])); } catch { return {}; }
}
/** What a referral from Sales already knows about the applicant (good once, for 30 days). */
export async function referralPrefill(token: string): Promise<{ contact: string | null; email: string | null; phone: string | null; service: string | null; area: string | null } | null> {
  if (!/^[0-9a-f-]{36}$/.test(token)) return null;
  return server('sub_referral_prefill', { token });
}

// ------------------------------------------------------------------ sign-in
export async function sendSubLink(_: SubState, f: FormData): Promise<SubState> {
  const token = newToken();
  try {
    await server('sub_login_begin', { email: str(f, 'email', 200), token_sha256: tokenHash(token), link: `${env.siteOrigin}/subcontractor/sign-in/${token}`, rate_key: await rateKey() });
  } catch (e) { return { ok: false, message: showable(e) }; }
  return { ok: true, message: 'If that email belongs to a subcontractor account, a sign-in link is on its way. It works once, for 15 minutes.' };
}
/** The link from the email opens a page with one button: a mail scanner opening the link never signs anyone in. */
export async function finishSubLink(_: SubState, f: FormData): Promise<SubState> {
  const token = str(f, 'token', 80);
  const session = newToken();
  let days = 30;
  try { days = (await server<{ days: number }>('sub_login_finish', { token_sha256: tokenHash(token), session_sha256: tokenHash(session) })).days; } catch (e) { return { ok: false, message: showable(e) }; }
  await setSubCookie(session, days);
  redirect('/subcontractor');
}
export async function signOutSub(): Promise<void> {
  const session = await subSession();
  if (session) await server('sub_logout', { session }).catch(() => undefined);
  await clearSubCookie();
  redirect('/subcontractor/sign-in');
}

// ------------------------------------------------------------------ onboarding
export async function saveSubProfile(_: SubState, f: FormData): Promise<SubState> {
  return run('sub_profile_save', { legal_name: str(f, 'legal_name', 160), contact_name: str(f, 'contact_name', 120), business_number: str(f, 'business_number', 20), phone: str(f, 'phone', 40),
    address: str(f, 'address', 200), city: str(f, 'city', 80), postal: str(f, 'postal', 10), services: all(f, 'services'), areas: all(f, 'areas') }, 'Saved.', ['/subcontractor', '/subcontractor/onboarding']);
}
export async function uploadSubDocument(_: SubState, f: FormData): Promise<SubState> {
  const home = await subCall<{ company: { id: string } }>('sub_home');
  const saved = await storeFile(f.get('file') as File, `sub-docs/${home.company.id}`, 'document');
  if (!saved.ok) return saved;
  return run('sub_document_add', { kind: str(f, 'kind', 20), expires_on: str(f, 'expires_on', 10), file_key: saved.key }, 'Uploaded. Dispatch checks it within one business day.', ['/subcontractor/onboarding']);
}
export async function startSubAgreement(): Promise<SubState> {
  let go: string;
  try {
    const b = await subCall<{ fleet_id: string; signer_name: string; signer_email: string; fields: Record<string, string | number> }>('sub_agreement_begin');
    const r = await createSignRequest(esignDb, { kind: 'subcontractor_agreement', subject: `sub:${b.fleet_id}`, partyId: b.fleet_id, signerName: b.signer_name, signerEmail: b.signer_email,
      fields: b.fields, expiresIn: '7 days', footer: 'CleanGuys subcontractor agreement' });
    await subCall('sub_agreement_link', { sign_request_id: r.id });
    go = `/sign/${r.token}?back=sub`;
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  redirect(go);
}
export async function startSubPayouts(): Promise<SubState> {
  let go: string;
  try {
    // owner rule 2026-11-24: no payout accounts with a processor (Connect payouts are not offered): the team sends each payout by e-Transfer
    if (payments().mode !== 'fake') return { ok: true, message: 'Nothing to set up: your payouts are sent by Interac e-Transfer to the email on your account.' };
    const b = await subCall<{ party: { id: string; email: string; name: string }; account_id: string | null }>('sub_payout_party');
    const r = await connectOnboarding(payments().adapter, payDb, { party: b.party, accountId: b.account_id, country: 'CA',
      refreshUrl: `${env.siteOrigin}/subcontractor/onboarding`, returnUrl: `${env.siteOrigin}/subcontractor/payouts/return` });
    go = r.url;
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) || 'Payout set-up is not available right now. Try again in a moment.' }; }
  redirect(go);
}

// ------------------------------------------------------------------ jobs
export async function answerOffer(_: SubState, f: FormData): Promise<SubState> {
  const accept = str(f, 'accept') === 'yes';
  const r = await run('sub_offer_answer', { offer_id: str(f, 'offer_id', 40), accept, reason: str(f, 'reason', 300) }, accept ? 'The job is yours. The address and checklist are below.' : 'Declined. Thanks for answering.', ['/subcontractor', '/subcontractor/jobs']);
  if (r.ok && accept) revalidatePath(`/subcontractor/jobs/${str(f, 'job_id', 40)}`);
  return r;
}
export async function clockJob(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40); const action = str(f, 'action', 3);
  return run('sub_clock', { id, action, lat: str(f, 'lat', 20), lng: str(f, 'lng', 20) }, action === 'in' ? 'Clocked in.' : 'Clocked out.', [`/subcontractor/jobs/${id}`, '/subcontractor/earnings']);
}
export async function addSubNote(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  return run('sub_note_add', { id, body: str(f, 'body', 2000) }, 'Note sent to Dispatch.', [`/subcontractor/jobs/${id}`]);
}
export async function saveHours(_: SubState, f: FormData): Promise<SubState> {
  const hours: Record<string, [string, string] | null> = {};
  for (let d = 0; d < 7; d++) hours[String(d)] = f.get(`on_${d}`) === 'on' ? [str(f, `start_${d}`, 5), str(f, `end_${d}`, 5)] : null;
  return run('sub_hours_save', { hours, teams: str(f, 'teams', 2) }, 'Hours saved. New offers follow them.', ['/subcontractor/calendar']);
}
export async function addTimeOff(_: SubState, f: FormData): Promise<SubState> {
  return run('sub_time_off', { from: str(f, 'from', 10), to: str(f, 'to', 10) || str(f, 'from', 10), reason: str(f, 'reason', 200) }, 'Time off saved. No offers for those days; Dispatch were told about any job already booked.', ['/subcontractor/calendar']);
}
export async function removeTimeOff(_: SubState, f: FormData): Promise<SubState> {
  return run('sub_time_off', { action: 'remove', id: str(f, 'id', 40) }, 'Removed.', ['/subcontractor/calendar']);
}
export async function setJobStatus(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  const label: Record<string, string> = { en_route: 'Marked on the way. The client is told.', in_progress: 'Marked started.', completed: 'Job done. The client is told and your payout goes to Finance.' };
  return run('sub_job_status', { id, status: str(f, 'status', 20) }, label[str(f, 'status', 20)] ?? 'Saved.', ['/subcontractor', `/subcontractor/jobs/${id}`]);
}
export async function saveChecklist(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  return run('sub_checklist_save', { id, ticked: f.getAll('ticked').map(String) }, 'Checklist saved.', [`/subcontractor/jobs/${id}`]);
}
export async function addJobPhoto(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  if (!/^[0-9a-f-]{36}$/.test(id)) return { ok: false, message: 'That job was not found.' };
  const saved = await storeFile(f.get('photo') as File, `job-photos/${id}`, 'photo');
  if (!saved.ok) return saved;
  return run('sub_photo_add', { id, kind: str(f, 'kind', 10), key: saved.key }, 'Photo added.', [`/subcontractor/jobs/${id}`]);
}
export async function reportIssue(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  return run('sub_issue_add', { id, kind: str(f, 'kind', 20), body: str(f, 'body', 2000) }, 'Sent to Dispatch. They answer here and by email.', [`/subcontractor/jobs/${id}`]);
}
export async function readNotices(): Promise<SubState> {
  return run('sub_notices_read', {}, 'All read.', ['/subcontractor']);
}

// ------------------------------------------------------------------ the company's own partner site (0038)
/** Contrast of white text on the colour (WCAG): buttons and links on a partner site must stay readable. */
function contrastOnWhite(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  return 1.05 / (l + 0.05);
}
export async function saveSite(_: SubState, f: FormData): Promise<SubState> {
  const color = str(f, 'color', 7).toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(color)) return { ok: false, message: 'Choose the main colour.' };
  if (contrastOnWhite(color) < 4.5) return { ok: false, message: 'That colour is too light for white text on buttons. Choose a darker shade.' };
  let logo: string | undefined;
  const file = f.get('logo') as File | null;
  if (file && file.size > 0) {
    const home = await subCall<{ company: { id: string } }>('sub_home');
    const saved = await storeFile(file, `site-logos/${home.company.id}`, 'photo');
    if (!saved.ok) return saved;
    logo = saved.key;
  }
  const prices = f.getAll('price_service').map((s, i) => ({ service: String(s), from: String(f.getAll('price_from')[i] ?? '') }));
  let r: { missing?: string[] };
  try {
    r = await subCall<{ missing?: string[] }>('wl_site_save', { brand_name: str(f, 'brand_name', 60), slug: str(f, 'slug', 40).toLowerCase(), tagline: str(f, 'tagline', 120), about: str(f, 'about', 1500),
    color, phone: str(f, 'phone', 40), email: str(f, 'email', 200), logo_key: logo, prices });
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  revalidatePath('/subcontractor/site');
  return { ok: true, message: r.missing?.length ? `Saved. ${r.missing.join(', ')} cannot be sold on your site until CleanGuys sets its minimum price. CleanGuys has been told; save again once it shows on this page.` : 'Your site is saved.' };
}
export async function publishSite(_: SubState, f: FormData): Promise<SubState> {
  const live = str(f, 'live') === 'yes';
  return run('wl_site_publish', { live }, live ? 'Your site is live.' : 'Your site is offline. Saved as a draft.', ['/subcontractor/site']);
}
// ------------------------------------------------------------------ the own domain (0040): written, proven by DNS, then paid monthly
export async function setDomain(_: SubState, f: FormData): Promise<SubState> {
  return run('wl_domain_set', { domain: str(f, 'domain', 200) }, str(f, 'domain', 200) ? 'Saved. Add the DNS record below, then check it.' : 'Your own domain is removed from the site.', ['/subcontractor/site']);
}
export async function checkDomain(): Promise<SubState> {
  let ctx: { domain: string | null; slug: string };
  try {
    ctx = await subCall<{ domain: string | null; slug: string }>('wl_domain_context', {});
    const site = await subCall<{ root: string | null }>('wl_site_get');
    if (!ctx.domain || !site.root) return { ok: false, message: 'Write your domain first.' };
    if (!(await domainPointsAtSite(ctx.domain, `${ctx.slug}.${site.root}`))) return { ok: false, message: `We do not see the record yet. Add it at your domain provider, wait a few minutes (it can take longer), then check again.` };
    await subCall('wl_domain_verified', { domain: ctx.domain });
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  revalidatePath('/subcontractor/site');
  return { ok: true, message: 'Your domain points at your site. You can subscribe now.' };
}
export async function subscribeDomain(): Promise<SubState> {
  let url: string;
  try {
    if (!paymentsReady()) return { ok: false, message: 'Card payments are not open yet. Try again soon.' };
    const ctx = await subCall<{ fleet_id: string; company: string; email: string; domain: string; customer_id: string | null; price_cents: number }>('wl_domain_context', { for: 'subscribe' });
    let customer = ctx.customer_id;
    if (!customer) {
      customer = (await payments().adapter.createCustomer({ email: ctx.email, name: ctx.company, partyId: ctx.fleet_id, idempotencyKey: `domain-customer:${ctx.fleet_id}` })).id;
      await subCall('wl_domain_customer_set', { fleet_id: ctx.fleet_id, customer_id: customer });
    }
    const back = `${env.siteOrigin}/subcontractor/site`;
    const subs = subscriptions();
    if (!subs) return { ok: false, message: 'Monthly card payments are not open. The CleanGuys team will email you an invoice for your own domain.' };
    const c = await subs.checkout({ customerId: customer, domain: ctx.domain, amountCents: ctx.price_cents, fleetId: ctx.fleet_id, successUrl: `${back}?domain=paid`, cancelUrl: `${back}?domain=cancelled` });
    // the fake provider takes payment at once
    if (c.instant) await server('wl_domain_event', domainEventFromFacts(c.instant, ctx.fleet_id, false));
    url = c.url;
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  redirect(url);
}
export async function cancelDomain(): Promise<SubState> {
  try {
    const ctx = await subCall<{ fleet_id: string; sub_id: string | null; status: string | null }>('wl_domain_context', {});
    if (!ctx.sub_id || !['active', 'past_due'].includes(ctx.status ?? '')) return { ok: false, message: 'There is no monthly payment to cancel.' };
    const subs = subscriptions();
    if (!subs) return { ok: false, message: 'There is no monthly card payment to cancel: the team invoices the own domain. Reply to the invoice to stop it.' };
    const facts = await subs.cancel(ctx.sub_id, ctx.status === 'active');
    await server('wl_domain_event', domainEventFromFacts(facts, ctx.fleet_id, facts.status === 'canceled'));
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  revalidatePath('/subcontractor/site');
  return { ok: true, message: 'Cancelled. Your own domain stays on to the end of the month you paid for.' };
}
export async function sendPartnerQuote(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  const labels = f.getAll('label').map(String), qty = f.getAll('quantity').map(String), unit = f.getAll('unit').map(String);
  const lines = labels.map((label, i) => ({ label: label.trim().slice(0, 120), quantity: (qty[i] ?? '1').trim() || '1', unit: (unit[i] ?? '').trim() })).filter((l) => l.label || l.unit);
  return run('wl_quote_send', { id, lines, note: str(f, 'note', 1000) }, 'Quote sent. The client gets it by email in your name.', ['/subcontractor/site', `/subcontractor/site/leads/${id}`]);
}
