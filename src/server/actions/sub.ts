'use server';
import { pageField } from '@almash/kit/track';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isHuman } from '@/server/human';
import { env } from '@/lib/env';
import { Refusal, server, showable } from '@/lib/db';
import { bankParams, buyPlanWith, changePlanWith, checkDomainWith, colourRefusal, startAgreement } from '@/features/subs/glue';
import { choicesFromForm, CREW_NOTICE_COPY } from '@/features/notices/choices';
import { COPY } from '@/features/subs/copy';
import { rateKey } from '@/server/request';
import { thisDevice } from '@/server/sign-in-device';
import { headers } from 'next/headers';
import { clearSubCookie, deleteCompany, newToken, setSubCookie, storeFile, subCall, subSession, tokenHash } from '@/server/sub';
import { once, ownerOf, sentIds, uploadCompany, uploadedKeys } from '@/server/uploads';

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

/** A save that waited for its files: once for its key, for the signed-in company. */
async function forCompany(f: FormData, place: string, save: (company: string) => Promise<SubState>): Promise<SubState> {
  const session = await subSession();
  if (!session) return { ok: false, message: 'Sign in again to continue.' };
  try { const company = await uploadCompany({ session }); return await once(f.get('key'), ownerOf.crew(company), place, () => save(company)); }
  catch (e) { if (e instanceof Refusal) return { ok: false, message: e.message }; throw e; }
}

/** What we send you (0240): every kind in one save. */
export async function saveSubNotices(_: SubState, f: FormData): Promise<SubState> { return run('crew_notices_save', { choices: choicesFromForm(f) }, CREW_NOTICE_COPY.saved, ['/subcontractor/onboarding']); }

// ------------------------------------------------------------------ the public application
export async function applySub(_: SubState, f: FormData): Promise<SubState> {
  if (str(f, 'company_website')) return { ok: true, message: 'Thanks. We got your application.' };
  const h = await headers();
  const human = await isHuman(str(f, 'turnstile', 2048), h);
  if (!human) return { ok: false, message: 'We could not confirm the security check. Reload the page and try again.' };
  try {
    await server('sub_apply', { company: str(f, 'company', 120), contact: str(f, 'contact', 120), email: str(f, 'email', 200), phone: str(f, 'phone', 40), services: all(f, 'services'),
      areas: all(f, 'areas'), years: str(f, 'years', 3), crew_size: str(f, 'crew_size', 4), about: str(f, 'about', 1000), rate_key: await rateKey(h),
      from: str(f, 'from', 40), referrer: pageField(f.get('referrer')) ?? '', utm: utmOf(str(f, 'utm', 400)) });
  } catch (e) { return { ok: false, message: showable(e) }; }
  return { ok: true, message: 'Thanks. We got your application and reply within two business days. Check your email for the receipt.' };
}

/** The tracked link's tags as an object (source, medium, campaign only). */
function utmOf(raw: string): Record<string, string> {
  try { const o = JSON.parse(raw || '{}') as Record<string, unknown>; return Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign'].filter((k) => typeof o[k] === 'string').map((k) => [k, String(o[k]).slice(0, 80)])); } catch { return {}; }
}
/** What a referral from Sales already knows about the applicant (good once, for 30 days). */
export async function referralPrefill(token: string): Promise<{ contact: string | null; email: string | null; phone: string | null; service: string | null; area: string | null; company?: string | null } | null> {
  if (!/^[0-9a-f-]{36}$/.test(token)) return null;
  return server('sub_referral_prefill', { token });
}

// ------------------------------------------------------------------ sign-in
export async function sendSubLink(_: SubState, f: FormData): Promise<SubState> {
  const token = newToken();
  try {
    await server('sub_login_begin', { email: str(f, 'email', 200), token_sha256: tokenHash(token), link: `${env.siteOrigin}/subcontractor/sign-in/${token}`, rate_key: await rateKey() });
  } catch (e) { return { ok: false, message: showable(e) }; }
  return { ok: true, message: COPY.signIn.sent };
}
/** The link from the email opens a page with one button: a mail scanner opening the link never signs anyone in. */
export async function finishSubLink(_: SubState, f: FormData): Promise<SubState> {
  const token = str(f, 'token', 80);
  const session = newToken();
  let days = 30;
  try { days = (await server<{ days: number }>('sub_login_finish', { token_sha256: tokenHash(token), session_sha256: tokenHash(session), ...(await thisDevice()) })).days; } catch (e) { return { ok: false, message: showable(e) }; }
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
    address: str(f, 'address', 200), city: str(f, 'city', 80), postal: str(f, 'postal', 10), services: all(f, 'services'), areas: all(f, 'areas') }, COPY.account.saved, ['/subcontractor', '/subcontractor/onboarding']);
}
export async function uploadSubDocument(_: SubState, f: FormData): Promise<SubState> {
  return forCompany(f, 'crew-document-save', async (company) => {
    const [file_key] = await uploadedKeys(ownerOf.crew(company), 'crew-document', company, sentIds(f), 1);
    if (!file_key) return { ok: false, message: 'Choose a file first.' };
    return run('sub_document_add', { kind: str(f, 'kind', 20), expires_on: str(f, 'expires_on', 10), file_key }, COPY.account.docsDone, ['/subcontractor/onboarding']);
  });
}
export async function startSubAgreement(): Promise<SubState> {
  let go: string;
  try { go = `/sign/${(await startAgreement(subCall)).token}?back=sub`; } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  redirect(go);
}
/** The company's bank account for payouts (REQ-088). The number is encrypted here before it reaches the database; only the
 *  last four digits are ever shown again. An Admin verifies it before Airwallex pays it; until then payouts go by e-Transfer. */
export async function saveSubBank(_: SubState, f: FormData): Promise<SubState> {
  const b = await bankParams({ holder: str(f, 'holder', 120), institution_no: str(f, 'institution_no', 3), transit_no: str(f, 'transit_no', 5), account_no: str(f, 'account_no', 30) });
  if (!b.ok) return b;
  return run('sub_bank_save', b.p, COPY.account.bankDone, ['/subcontractor', '/subcontractor/onboarding']);
}

// ------------------------------------------------------------------ jobs
export async function answerOffer(_: SubState, f: FormData): Promise<SubState> {
  const accept = str(f, 'accept') === 'yes';
  const r = await run('sub_offer_answer', { offer_id: str(f, 'offer_id', 40), accept, reason: str(f, 'reason', 300) }, accept ? COPY.job.accepted : COPY.job.declined, ['/subcontractor', '/subcontractor/jobs']);
  if (r.ok && accept) revalidatePath(`/subcontractor/jobs/${str(f, 'job_id', 40)}`);
  return r;
}
export async function clockJob(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40); const action = str(f, 'action', 3);
  return run('sub_clock', { id, action, lat: str(f, 'lat', 20), lng: str(f, 'lng', 20) }, action === 'in' ? COPY.job.clockedInDone : COPY.job.clockedOutDone, [`/subcontractor/jobs/${id}`, '/subcontractor/earnings']);
}
export async function addSubNote(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  return run('sub_note_add', { id, body: str(f, 'body', 2000) }, COPY.job.noteDone, [`/subcontractor/jobs/${id}`]);
}
export async function saveHours(_: SubState, f: FormData): Promise<SubState> {
  const hours: Record<string, [string, string] | null> = {};
  for (let d = 0; d < 7; d++) hours[String(d)] = f.get(`on_${d}`) === 'on' ? [str(f, `start_${d}`, 5), str(f, `end_${d}`, 5)] : null;
  return run('sub_hours_save', { hours, teams: str(f, 'teams', 2) }, COPY.calendar.hoursDone, ['/subcontractor/calendar']);
}
export async function addTimeOff(_: SubState, f: FormData): Promise<SubState> {
  return run('sub_time_off', { from: str(f, 'from', 10), to: str(f, 'to', 10) || str(f, 'from', 10), reason: str(f, 'reason', 200) }, COPY.calendar.offDone, ['/subcontractor/calendar']);
}
export async function removeTimeOff(_: SubState, f: FormData): Promise<SubState> {
  return run('sub_time_off', { action: 'remove', id: str(f, 'id', 40) }, COPY.calendar.offRemoved, ['/subcontractor/calendar']);
}
export async function setJobStatus(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  const save = () => run('sub_job_status', { id, status: str(f, 'status', 20) }, COPY.job.status[str(f, 'status', 20)] ?? 'Saved.', ['/subcontractor', `/subcontractor/jobs/${id}`]);
  return f.get('key') ? forCompany(f, 'crew-step', save) : save();
}
export async function saveChecklist(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  return run('sub_checklist_save', { id, ticked: f.getAll('ticked').map(String) }, COPY.job.checklistDone, [`/subcontractor/jobs/${id}`]);
}
export async function reportIssue(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  return run('sub_issue_add', { id, kind: str(f, 'kind', 20), body: str(f, 'body', 2000) }, COPY.job.issueDone, [`/subcontractor/jobs/${id}`]);
}
export async function readNotices(): Promise<SubState> {
  return run('sub_notices_read', {}, 'All read.', ['/subcontractor']);
}

// ------------------------------------------------------------------ the company's own partner site (0038)
export async function saveSite(_: SubState, f: FormData): Promise<SubState> {
  const color = str(f, 'color', 7).toLowerCase();
  const bad = colourRefusal(color);
  if (bad) return { ok: false, message: bad };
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
  return { ok: true, message: r.missing?.length ? COPY.site.savedMissing(r.missing) : COPY.site.saved };
}
export async function publishSite(_: SubState, f: FormData): Promise<SubState> {
  const live = str(f, 'live') === 'yes';
  return run('wl_site_publish', { live }, live ? COPY.site.publishedLive : COPY.site.publishedDraft, ['/subcontractor/site']);
}
// ------------------------------------------------------------------ the own domain and Pro (0131): written, proven by a TXT record, served on Pro
export async function setDomain(_: SubState, f: FormData): Promise<SubState> {
  return run('wl_domain_set', { domain: str(f, 'domain', 200) }, str(f, 'domain', 200) ? COPY.site.domainSaved : COPY.site.domainRemoved, ['/subcontractor/site']);
}
export async function checkDomain(): Promise<SubState> {
  let r: SubState;
  try { r = await checkDomainWith(subCall); } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  if (r.ok) revalidatePath('/subcontractor/site');
  return r;
}
/** The one thing a company can do on a plan's card (PlanPicker): choose or pay go to the pay page, cancel and resume change the plan. */
export async function planAction(_: SubState, f: FormData): Promise<SubState> {
  const what = str(f, 'do', 10);
  let url: string;
  try {
    if (what === 'cancel' || what === 'resume') { const r = await changePlanWith(subCall, what); if (r.ok) revalidatePath('/subcontractor/site'); return r; }
    const r = await buyPlanWith(subCall);
    if (!r.ok) return r;
    url = r.url;
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: showable(e) }; }
  redirect(url);
}
export async function sendPartnerQuote(_: SubState, f: FormData): Promise<SubState> {
  const id = str(f, 'id', 40);
  const labels = f.getAll('label').map(String), qty = f.getAll('quantity').map(String), unit = f.getAll('unit').map(String);
  const lines = labels.map((label, i) => ({ label: label.trim().slice(0, 120), quantity: (qty[i] ?? '1').trim() || '1', unit: (unit[i] ?? '').trim() })).filter((l) => l.label || l.unit);
  return run('wl_quote_send', { id, lines, note: str(f, 'note', 1000) }, COPY.lead.quoteDone, ['/subcontractor/site', `/subcontractor/site/leads/${id}`]);
}

export async function deleteSubAccount(_: SubState, f: FormData): Promise<SubState> {
  const session = await subSession();
  if (!session) redirect('/subcontractor/sign-in');
  try { await deleteCompany(session, str(f, 'confirm', 20)); } catch (e) { return { ok: false, message: showable(e) }; }
  await clearSubCookie();
  redirect('/?account=deleted');
}
