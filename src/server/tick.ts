import { indexNowKey } from '@almash/kit/seo';
import 'server-only';
import { FakeSender, isMessageCategory, runOutbox, sesConfig, sesSender, type OutboxRow, type Senders } from '@almash/kit/email';
import { runNotes } from '@/server/notes';
import { type Job } from '@almash/kit/platform';
import { tickWithHeal } from '@almash/kit/heal';
import { adminDigest, type DigestLine } from '@almash/kit/email';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { signDocs } from './sign-docs';
import { renderEmail, URGENT_TEXT } from '@/emails/templates';
import type { Brand } from '@/emails/theme';
import { markInvite, withInvites, type Invite } from '@/lib/invites';
import type { CalendarRow } from '@/lib/ics';
import { runPdfJobs, signedCopyHandler } from '@almash/kit/esign';
import { documents, esignDb } from '@/integrations/esign';
import { hubCommsHistory } from '@almash/kit/comms';
import { hubPost } from './session';
import { queueManualPayouts, runPayouts } from '@almash/kit/payments';
import { payDb, payments, paymentsReady, sendAirwallexPayouts } from '@/integrations/payments';
import { planCharge, renewDue } from '@almash/kit/plans/run';
import { chargeSavedCards } from './saved-cards';
import { facts } from './facts';
import { matchEtransfers } from './etransfers';
import { runPush } from './push';
import { forecast, type Box } from '@/integrations/weather';
import { runGlance } from './glance';
import { gscSync } from '@/integrations/search';
import { sitemapUrls } from './sitemap';
import { sweepQuoteUploads } from './quote-photos';
import { sweepKeptFiles } from './files-kept';
import { runGreetings, type GreetingRow } from '@almash/kit/greetings/model';

// The minute tick: one endpoint the server's scheduler calls every minute. Each job says how often it runs; one
// failing job never stops the next, and every run is logged (three failures in a row tell the Admins).
interface Claimed {
  rows: Array<{ id: string; to_address: string; subject: string; html: string; body_text: string; category: string; attempts: number; unsubscribe_url: string | null; template: string | null; vars: Record<string, unknown>; reply_to: string | null; site_id: string | null; /** the invite this email carries (0256) */ calendar?: CalendarRow | null; /** they may choose whether this kind comes (0240) */ tunable?: boolean }>;
  suppressed: string[]; unsubscribed: string[]; ses_used_today: number; resend_used_today: number;
  /** why the provider refuses, while mail waits and none left in the last half hour (0188) */
  refused?: string | null;
  /** partner sites of the claimed rows (0038): name, colour, origin, sender (no-reply@<name>.<root>, 0040), reply address */
  sites?: Record<string, { name: string; color: string; logo?: boolean; origin: string; from: string; email: string; phone: string; legal_name: string; address: string }>;
  settings: { from_name: string; from_address: string; ses_enabled: boolean; transactional_fallback: boolean; ses_daily_cap: number; resend_daily_cap: number; quiet_from: number; quiet_until: number };
}
/** Sent mail in a local or test run (EMAIL_PROVIDER=fake): kept in memory so a test can read it, never on the network. */
export const fakeMail = new FakeSender();

function senders(): Senders {
  if (env.emailProvider === 'fake') return { ses: fakeMail };
  const ses = sesConfig((k) => process.env[k]);
  return ses ? { ses: sesSender(ses) } : {};
}
const torontoOffsetMinutes = (now: Date): number => {
  const local = new Date(now.toLocaleString('en-US', { timeZone: 'America/Toronto' }));
  const utc = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
  return Math.round((local.getTime() - utc.getTime()) / 60_000);
};
/** A partner client's email: every link in it opens the partner's own site (the same path), never the platform's. */
export function partnerVars(vars: Record<string, unknown>, origin: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(vars ?? {})) {
    if (typeof v === 'string' && /^https?:\/\//.test(v)) { try { const u = new URL(v); out[k] = origin + u.pathname + u.search; continue; } catch { /* kept as it was */ } }
    out[k] = v;
  }
  return out;
}

/** What stands in the header and footer of CleanGuys' own emails. */
async function ownBrand(): Promise<Brand> {
  const f = await facts();
  return { name: f.business_name, origin: env.siteOrigin, phone: f.support_phone, email: f.support_email, legalName: f.legal_name, address: f.mailing_address, tagline: f.tagline };
}

const NO_PROVIDER = 'the email service is off, resting or at its limit for the day';

export async function sendOutbox(now = new Date()): Promise<{ sent: number; held: number; failed: number }> {
  const c = await server<Claimed>('outbox_claim', { limit: 50 });
  if (!c.rows.length) {
    if (c.refused) throw new Error(`No email left: ${c.refused}`);
    return { sent: 0, held: 0, failed: 0 };
  }
  const brand = await ownBrand();
  const subjects = new Map<string, string>();
  // one send per sender: CleanGuys' own mail, and each partner site's mail from its own name with its reply address
  const groups = new Map<string, { from: string; rows: OutboxRow[] }>([['', { from: `${c.settings.from_name} <${c.settings.from_address}>`, rows: [] }]]);
  const unrendered: Array<{ id: string; error: string }> = [];
  const invites = new Map<string, Invite>();
  for (const r of c.rows) {
    const site = r.site_id ? c.sites?.[r.site_id] : undefined;
    if (r.site_id && (!site || !/^no-reply@[a-z0-9.-]+\.[a-z]{2,}$/.test(site.from))) { unrendered.push({ id: r.id, error: 'partner sender not set' }); continue; }
    const b = site ? { name: site.name, origin: site.origin, phone: site.phone, email: site.email, legalName: site.legal_name, address: site.address, tagline: '', partner: { color: site.color, logo: site.logo === true } } : brand;
    // a holiday greeting was written when it was queued (sendGreetings); every other row is written here
    const m = r.template && r.template !== 'holiday_greeting' ? renderEmail(r.template, { ...(site ? partnerVars(r.vars, site.origin) : r.vars), ...(r.calendar ? { invite: r.calendar.method } : {}) }, b, r.unsubscribe_url, r.tunable === true) : { subject: r.subject, html: r.html, text: r.body_text };
    // a row with no template, or a category the routing does not know, is failed and never sent
    if (!m || !m.subject || !isMessageCategory(r.category)) { unrendered.push({ id: r.id, error: 'no template or unknown category' }); continue; }
    subjects.set(r.id, m.subject);
    if (r.calendar) invites.set(r.id, { calendar: r.calendar, to: r.to_address, by: { name: b.name, email: b.email || (site ? site.from : r.reply_to ?? c.settings.from_address) } });
    const key = site ? r.site_id! : '';
    if (!groups.has(key)) groups.set(key, { from: `${site!.name.replace(/[<>"]/g, '')} <${site!.from}>`, rows: [] });
    groups.get(key)!.rows.push({ id: r.id, to: r.to_address, subject: m.subject, html: r.calendar ? markInvite(m.html, r.id) : m.html, text: m.text, category: r.category, attempts: r.attempts, unsubscribeUrl: r.unsubscribe_url ?? undefined,
      replyTo: site ? site.email : r.reply_to ?? undefined });
  }
  const out: Awaited<ReturnType<typeof runOutbox>> = [], by = senders(), via: Senders = by.ses ? { ses: withInvites(by.ses, invites) } : by;
  let sesUsed = c.ses_used_today;
  for (const g of groups.values()) {
    if (!g.rows.length) continue;
    const res = await runOutbox(g.rows, g.from, via, {
      now: now.getTime(), suppressed: new Set(c.suppressed), sesUsedToday: sesUsed, sesDailyCap: c.settings.ses_daily_cap, sesEnabled: c.settings.ses_enabled,
      // every category goes through Amazon SES (kit 0.4, owner Dec 5 2026: no Resend)
      unsubscribed: new Set(c.unsubscribed),
      quiet: { from: c.settings.quiet_from, until: c.settings.quiet_until, offsetMinutes: torontoOffsetMinutes(now) }
    });
    for (const o of res) if (o.status === 'sent' && o.provider === 'ses') sesUsed++;
    out.push(...res);
  }
  await server('outbox_result', { outcomes: [
    ...out.map((o) => ({ id: o.id, status: o.status, subject: subjects.get(o.id), ...('provider' in o ? { provider: o.provider, message_id: o.messageId } : {}), ...('error' in o ? { error: o.error } : 'reason' in o && o.reason === 'no_provider' ? { error: NO_PROVIDER } : {}), ...('retryAt' in o ? { retry_at: o.retryAt } : {}) })),
    ...unrendered.map((u) => ({ id: u.id, status: 'failed', error: u.error }))
  ] });
  const sent = out.filter((o) => o.status === 'sent').length;
  const refused = out.flatMap((o) => ((o.status === 'retry' || o.status === 'failed') && 'error' in o && o.error ? [o.error] : o.status === 'held' && o.reason === 'no_provider' ? [NO_PROVIDER] : []));
  // nothing left and the provider said why: the run failed, so the Admins hear the reason after three in a row
  if (!sent && refused.length) throw new Error(`No email left: ${refused[0]}`);
  return { sent, held: out.filter((o) => o.status === 'held' || o.status === 'retry').length, failed: out.filter((o) => o.status === 'failed').length + unrendered.length };
}

/** Search Console, once a day (the database holds the gate): the pages inspected are this site's own sitemap. */
export async function syncSearchConsole() {
  return gscSync({ begin: async () => server<{ due: boolean }>('gsc_sync_begin', { pages: (await sitemapUrls()).map((u) => ({ path: u.path })) }), finish: (p) => server('gsc_sync_finish', { p }) });
}

async function indexNow(): Promise<void> {
  const q = await server<{ origin: string; urls: string[] }>('indexnow_claim');
  if (!q.urls.length) return;
  const host = new URL(q.origin).host;
  let ok = false, retry: string | null = null, why = 'no answer';
  try {
    const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ host, key: indexNowKey(q.origin), keyLocation: `${q.origin}/indexnow.txt`, urlList: q.urls }) });
    ok = r.status === 200 || r.status === 202;
    retry = r.headers.get('retry-after'); why = `answered ${r.status}`;
  } catch { ok = false; }
  await server('indexnow_result', { ok, retry_after: retry && /^\d+$/.test(retry) ? retry : '', urls: q.urls });
  if (!ok) throw new Error(`IndexNow: ${why}`);
}

/** Pro on partner sites (0131): renewals from the card on file, plans that end, answers that were lost. Nothing is charged while cards are off. */
export const plansDue = () => renewDue(payDb, { charge: paymentsReady() ? planCharge(payments().adapter, payDb) : null });

/** The forecast around the jobs of the next days. A service that does not answer changes nothing: the last forecast
 *  stays until it is a day and a half old, and the run is logged as failed. */
export async function readWeather(): Promise<{ stations: number }> {
  const box = await server<Box | null>('weather_begin');
  if (!box) return { stations: 0 };
  const stations = await forecast(box);
  if (stations.length) await server('weather_save', { stations });
  return { stations: stations.length };
}

/** A greeting on every holiday (0170). The database holds every gate: with no mailing address no run
 *  opens and nobody comes back, and greetings stop at half of the day's sending limit. The address comes with each row, never from the cached facts. */
export async function sendGreetings(): Promise<{ queued: number; failed: number }> {
  const brand = await ownBrand();
  return runGreetings({ open: () => server('greeting_open'), next: (limit) => server<GreetingRow[]>('greeting_next', { limit }), queue: async (row, w) => {
    const to = row as GreetingRow & { unsubscribe: string; mailing_address: string };
    const m = renderEmail('holiday_greeting', { first_name: row.name, greeting: w.subject, message: w.message, solemn: row.solemn, partner: row.partner, code: w.code?.code, saves: w.code?.saves, until: w.code?.until }, { ...brand, address: to.mailing_address }, to.unsubscribe)!;
    return server<boolean>('greeting_queue', { run: row.run_id, email: row.email, subject: m.subject, html: m.html, text: m.text, unsubscribe: to.unsubscribe });
  } });
}

async function siteCheck(): Promise<void> {
  const h = await server<{ db_schema: string }>('health');
  await server('site_check_record', { ok: Boolean(h.db_schema), detail: h.db_schema ? '' : 'database' });
}

/** Urgent client texts (a failed card, crew on the way, job done, a job we cancelled, the second invoice reminder) go
 *  out on the shared line through the hub, which keeps quiet hours and STOP for every business. Without the hub's
 *  text gateway they wait, and after two hours they are dropped, never sent late (the email always went). */
export async function sendTexts(): Promise<{ sent: number }> {
  const due = await server<Array<{ id: string; to_phone: string; template: string | null; vars: Record<string, unknown>; thread_id: string | null; body: string | null; signed_by: string | null }>>('text_claim', {});
  if (!due.length) return { sent: 0 };
  const outcomes: Array<{ id: string; status: string; error?: string }> = [];
  for (const t of due) {
    // an answer from the inbox (0236) has its own words; the hub signs it with the first name
    const body = t.body ?? URGENT_TEXT[t.template ?? '']?.(t.vars ?? {}, env.siteOrigin);
    if (!body) { outcomes.push({ id: t.id, status: 'failed', error: 'no text for this notice' }); continue; }
    try {
      const r = (await hubPost('/internal/v1/comms/text', { to: t.to_phone, body, idempotency_key: `cleanguys:${t.id}`,
        // words no colleague wrote (0242, a lead who left only a phone number): the hub adds our name and how to stop, and keeps quiet hours
        ...(t.body && !t.signed_by ? { kind: 'marketing', urgent: false } : { kind: 'transactional', ...(t.body ? { signed_by: t.signed_by, about: { kind: 'conversation', id: t.thread_id } } : {}) }) })) as { data?: { id?: string; refused?: string } } | null;
      if (r?.data?.id) outcomes.push({ id: t.id, status: 'sent' });
      // out of credits pauses the line (0050): the email of the same notice stands in, and one text retries every 30 minutes
      else if (r?.data?.refused && /credit|balance|funds|payment_required/i.test(r.data.refused)) outcomes.push({ id: t.id, status: 'paused', error: r.data.refused });
      else outcomes.push({ id: t.id, status: r?.data?.refused && r.data.refused !== 'quiet_hours' ? 'failed' : 'retry', error: r?.data?.refused ?? 'no answer' });
    } catch (e) { outcomes.push({ id: t.id, status: 'retry', error: e instanceof Error ? e.message.slice(0, 120) : 'hub not reached' }); }
  }
  await server('text_result', { outcomes });
  return { sent: outcomes.filter((o) => o.status === 'sent').length };
}

/** Leads who left only a phone number (0242): whether one answered stands only on the shared line, so it is asked before
 *  each text. No answer from the line, no text: the run fails and the Admins hear it after three in a row. */
export async function leadTexts(): Promise<{ sent: number; ended: number }> {
  const due = await server<Array<{ lead_id: string; phone: string; step: number; since: string; first_at: string | null; ours: OurText[] }>>('lead_texts_due');
  const n = { sent: 0, ended: 0 }; let down = '';
  for (const d of due) {
    const h = await hubCommsHistory({ base: env.hubInternalUrl(), keyId: env.toHub.keyId ?? '', secret: env.toHub.secret ?? '' }, { phone: d.phone });
    if (!h.ok) { down = h.message; continue; }
    const r = await server<{ sent: boolean; why?: string }>('lead_text_go', { lead_id: d.lead_id, step: d.step, ...lineSays(h.data.events, d) });
    if (r.sent) n.sent++; else if (r.why === 'answered' || r.why === 'taken') n.ended++;
  }
  if (down) throw new Error(`Texts to leads wait: ${down}`);
  return n;
}
/** A text this site sent by itself: its words (null for a fixed notice) and when. */
type OurText = { body: string | null; at: string };
/** What the shared line says about a lead: who spoke since they asked, and whether our first text stands there. A text from us that this
 *  site did not send was written by a colleague, so it counts as us speaking. The hub adds our name to ours, so its words stand inside. */
export function lineSays(events: ReadonlyArray<{ channel: string; direction: string; at: string; duration: number | null; body?: string | null }>, d: { since: string; first_at: string | null; ours?: ReadonlyArray<OurText> }): { heard: 'them' | 'us' | ''; seen: boolean } {
  const since = Date.parse(d.since), first = d.first_at ? Date.parse(d.first_at) : NaN;
  const now = events.filter((e) => Date.parse(e.at) >= since);
  const plain = (x: string) => x.replace(/\s+/g, ' ').trim();
  const byHand = (e: { at: string; body?: string | null }) => !(d.ours ?? []).some((o) => (o.body && e.body ? plain(e.body).includes(plain(o.body)) : Math.abs(Date.parse(e.at) - Date.parse(o.at)) < 15 * 60_000));
  return { heard: now.some((e) => e.direction === 'in') ? 'them' : now.some((e) => (e.channel === 'call' ? (e.duration ?? 0) > 0 : e.channel === 'text' && byHand(e))) ? 'us' : '',
    seen: events.some((e) => e.channel === 'text' && e.direction === 'out' && Date.parse(e.at) >= first) };
}

/** Signed service agreements: the PDF copy with its certificate, made after the signature so nobody waits for it. */
const pdfJobs = () => runPdfJobs(esignDb, { signed_copy: signedCopyHandler(esignDb, documents(), { verifyUrl: `${env.siteOrigin}/terms` }) });

export const JOBS: readonly Job[] = [
  { name: 'texts', every: 1, run: () => sendTexts() },
  { name: 'pdf_jobs', every: 1, run: pdfJobs },
  // documents to sign (0180): the signed copies and their emails, PDFs of withdrawn ones, and a daily look at the signatures
  { name: 'sign_copies', every: 1, run: () => signDocs.copies() },
  { name: 'sign_files', every: 60, run: () => signDocs.clearFiles() },
  { name: 'sign_check', dailyAt: '03:40', run: () => signDocs.check() },
  { name: 'sign_chase', dailyAt: '09:20', run: () => signDocs.chase() },   // who has not signed gets a reminder, then the desk a To do (0282)
  { name: 'notes', every: 60, run: () => runNotes() },
  { name: 'quote_uploads', every: 60, run: () => sweepQuoteUploads() },
  { name: 'quote_followups', every: 60, run: () => server('job_quote_followups') },
  { name: 'meetings', every: 5, run: () => server('job_meetings') },   // booked calls (0257): the reminder, and a colleague when somebody left
  { name: 'lead_follow', every: 5, run: () => server('job_lead_follow') },   // forms left unfinished (0176)
  { name: 'lead_texts', every: 5, run: () => leadTexts() },   // leads with a phone number only, off until an Admin turns it on (0242)
  { name: 'notice_day', every: 30, run: () => server('job_notice_day') },   // one email a day for who chose that (0240)
  // 0219: new dates that wait for an answer, the morning of a visit, the week of a crew company, book again (an offer email)
  { name: 'date_watch', every: 15, run: () => server('job_date_watch') },
  { name: 'today_reminders', every: 15, run: () => server('job_today_reminders') },
  { name: 'crew_week', every: 30, run: () => server('job_crew_week') },
  { name: 'book_again', dailyAt: '10:20', run: () => server('job_book_again') },
  { name: 'slow_pages', every: 60, run: () => server('job_slow_pages') },   // one To do a day with the slowest staff pages (0236)
  { name: 'staff_digest', every: 30, run: () => server('job_staff_digest') },
  { name: 'staff_digest_evening', every: 30, run: () => server('job_staff_digest_evening') },   // and the week (0241): who mutes one gets none
  { name: 'staff_digest_week', every: 30, run: () => server('job_staff_digest_week') },
  { name: 'bank_receipts', every: 1, run: () => matchEtransfers() },
  { name: 'balance_chase', dailyAt: '10:05', run: () => server('job_balance_chase') },
  // before the outbox: a greeting held past its day is dropped before anything is sent
  { name: 'greetings', every: 1, run: () => sendGreetings() },
  { name: 'outbox', every: 1, run: () => sendOutbox() },
  { name: 'push', every: 1, run: () => runPush() },
  { name: 'glance', every: 1, run: () => runGlance() },
  { name: 'request_waiting', every: 1, run: () => server('job_request_waiting') },
  { name: 'site_check', every: 5, run: siteCheck },
  { name: 'indexnow', every: 5, run: indexNow },
  { name: 'gsc', every: 30, run: async () => { const r = await syncSearchConsole(); if (r.status === 'error') throw new Error(`Search Console: ${r.error ?? 'no answer'}`); } },
  { name: 'seo_stats', every: 60, run: () => server('job_seo_stats') },
  { name: 'chat_auto_close', every: 15, run: () => server('kit_job_chat_auto_close') },
  { name: 'visitor_purge', dailyAt: '03:10', run: () => server('job_visitor_purge') },
  { name: 'rate_purge', dailyAt: '03:20', run: () => server('job_rate_purge') },
  { name: 'game_purge', dailyAt: '03:30', run: () => server('job_game_purge') },
  // subcontractors (0037): offers that ran out, documents near or past expiry; approved payouts after their hold
  { name: 'sub_watch', every: 5, run: () => server('job_sub_watch') },
  { name: 'crew_steps', every: 60, run: () => server('crew_steps_tick') },   // companies that join (0182): the reminders and the To dos that follow them
  { name: 'sub_resign', every: 60, run: () => server('sub_resign_tick') },   // a new agreement to sign (0262): the reminders and what follows the date
  // near the start of a job (0162): not ready, a crew that has not started, somebody at the door
  { name: 'job_start_watch', every: 1, run: () => server('job_start_watch') },
  // the day is over and a job was not marked done (0272); private files past their keep time, none while the switch is off (0273)
  { name: 'job_unfinished', every: 15, run: () => server('job_unfinished_watch') },
  { name: 'files_kept', every: 60, run: sweepKeptFiles },
  { name: 'photo_watch', every: 60, run: () => server('job_photo_watch') },
  // a service with no price can be asked for, not booked: one To do for an Admin (0219)
  { name: 'kind_watch', every: 60, run: () => server('job_kind_watch') },
  // the forecast for outdoor jobs (0128), before the day starts and in the afternoon before the next one
  { name: 'weather_morning', dailyAt: '06:10', run: () => readWeather() },
  { name: 'weather_afternoon', dailyAt: '15:10', run: () => readWeather() },
  { name: 'recurring', every: 60, run: () => server('job_recurring') },
  { name: 'birthdays', dailyAt: '09:00', run: () => server('job_birthdays') },
  { name: 'season', dailyAt: '10:00', run: () => server('job_season') },
  { name: 'reviews', every: 60, run: () => server('job_reviews') },
  { name: 'company_documents', every: 720, run: () => server('job_company_documents') },
  // repeat visits (0266): invoices on their day, then saved cards on the due day. Both do nothing until an Admin turns them on
  { name: 'billing', every: 60, run: () => server('job_billing') },
  { name: 'card_charges', every: 15, run: () => chargeSavedCards() },
  { name: 'statements', every: 60, run: () => server('job_statements') },   // drafts for Finance (0267)
  { name: 'expense_reminder', dailyAt: '09:15', run: () => server('job_expense_reminder') },   // staff receipts, once a month (0268)
  { name: 'ledger', every: 5, run: () => server('job_ledger') },
  { name: 'clock_close', every: 60, run: () => server('job_clock_close') },
  // partner sites (0040): an own domain whose payment failed past its grace, or whose cancelled month ran out, goes back to the free address
  { name: 'wl_domains', every: 5, run: () => server('job_wl_domains') },
  { name: 'plans', every: 5, run: plansDue },
  // release 4 (the CarmaCars release 48 port, 0050): staff inactivity, academy reminders, listings to renew, dispute deadlines
  { name: 'staff_inactivity', dailyAt: '06:30', run: () => server('job_staff_inactivity') },
  { name: 'academy_nudges', every: 60, run: () => server('job_academy_nudges') },
  { name: 'listings', every: 60, run: () => server('job_listings') },
  { name: 'social_plan', dailyAt: '07:15', run: () => server('job_social_plan') },
  { name: 'disputes', every: 60, run: () => server('job_disputes') },
  // owner rule 2026-11-24: Connect payouts are not offered, so each payout due becomes an Admin To do (kit sql/manual-payout.sql.tmpl); the fake still pays out (tests)
  { name: 'payouts', every: 60, run: async () => { if (paymentsReady() && payments().mode === 'fake') { await runPayouts(payments().adapter, payDb); return; } try { await sendAirwallexPayouts(); } finally { await queueManualPayouts(payDb); } } },
  // CarmaCars release 50 port (0063): crash To dos with no report for 24 hours close; the Admins' daily email from 07:00
  { name: 'crash_sweep', every: 60, run: () => server('kit_crash_todos_sweep') },
  { name: 'admin_digest', every: 15, run: () => sendAdminDigests() },
  // REQ-108 (0082): a message with no reply in 10 minutes opens one To do
  { name: 'reply-watch', every: 1, run: () => server('job_reply_watch') },
  // Lens (0084): recordings, clicks and frames past the keep days go once an hour
  { name: 'lens', every: 60, run: () => server('job_lens_housekeeping') }
];

/** The Admin's daily email (kit sql/admin-email-quiet.sql.tmpl): one per Admin with lines waiting, from 07:00 Toronto. */
export async function sendAdminDigests(): Promise<number> {
  const due = await server<Array<{ staff_id: string; email: string; name: string; lines: DigestLine[] }>>('kit_admin_digest_due');
  for (const d of due) {
    const m = adminDigest(d.lines, `${env.siteOrigin}/admin`);
    await server('kit_admin_digest_queue', { p_staff: d.staff_id, p_to: d.email, p_vars: { first_name: d.name.split(' ')[0], items: m.items, count: d.lines.length, url: `${env.siteOrigin}/admin` }, p_ids: m.ids });
  }
  return due.length;
}

export async function runTick(now = new Date()) {
  // self-healing (0063): each result is reported, a job a fix asked for runs again once, then the engine runs
  const results = await tickWithHeal(JOBS, {
    // the names of all jobs first: a failed job that left the plan is forgotten, every other one stays until its next good run (0230)
    report: (r) => server<string[]>('kit_heal_tick_report', { p: [{ plan: JOBS.map((j) => j.name) }, ...r.map((x) => ({ name: x.name, ok: x.ok, error: x.error }))] }),
    heal: () => server('kit_job_heal')
  }, now, torontoOffsetMinutes(now), 'cleanguys');
  // quiet minutes are not logged; a failure always is
  const worth = results.filter((r) => !r.ok || !['request_waiting', 'texts', 'pdf_jobs', 'heal', 'admin_digest', 'glance', 'job_start_watch', 'greetings'].includes(r.name));
  if (worth.length) await server('job_log', { runs: worth }).catch(() => {});
  return results;
}
