'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createSignRequest } from '@almash/kit/esign';
import { connectOnboarding } from '@almash/kit/payments';
import { verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { server, showable } from '@/lib/db';
import { esignDb } from '@/integrations/esign';
import { payDb, payments } from '@/integrations/payments';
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
      areas: all(f, 'areas'), years: str(f, 'years', 3), crew_size: str(f, 'crew_size', 4), about: str(f, 'about', 1000), rate_key: await rateKey(h) });
  } catch (e) { return { ok: false, message: showable(e) }; }
  return { ok: true, message: 'Thanks. We got your application and reply within two business days. Check your email for the receipt.' };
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
    r = await subCall<{ missing?: string[] }>('wl_site_save', { brand_name: str(f, 'brand_name', 60), slug: str(f, 'slug', 40).toLowerCase(), custom_domain: str(f, 'custom_domain', 200), tagline: str(f, 'tagline', 120), about: str(f, 'about', 1500),
    color, phone: str(f, 'phone', 40), email: str(f, 'email', 200), logo_key: logo, prices });
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  revalidatePath('/subcontractor/site');
  return { ok: true, message: r.missing?.length ? `Saved. ${r.missing.join(', ')} cannot be sold on your site until CleanGuys sets its minimum price. CleanGuys has been told; save again once it shows on this page.` : 'Your site is saved.' };
}
export async function publishSite(_: SubState, f: FormData): Promise<SubState> {
  const live = str(f, 'live') === 'yes';
  return run('wl_site_publish', { live }, live ? 'Your site is live.' : 'Your site is offline. Saved as a draft.', ['/subcontractor/site']);
}
export async function sendPartnerQuote(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  const labels = f.getAll('label').map(String), qty = f.getAll('quantity').map(String), unit = f.getAll('unit').map(String);
  const lines = labels.map((label, i) => ({ label: label.trim().slice(0, 120), quantity: (qty[i] ?? '1').trim() || '1', unit: (unit[i] ?? '').trim() })).filter((l) => l.label || l.unit);
  return run('wl_quote_send', { id, lines, note: str(f, 'note', 1000) }, 'Quote sent. The client gets it by email in your name.', ['/subcontractor/site', `/subcontractor/site/leads/${id}`]);
}
