import 'server-only';
import { FakeSender, isMessageCategory, resendSender, runOutbox, sesConfig, sesSender, type OutboxRow, type Senders } from '@almash/kit/email';
import { tick, type Job } from '@almash/kit/platform';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { renderEmail, URGENT_TEXT } from '@/emails/templates';
import { runPdfJobs, signedCopyHandler } from '@almash/kit/esign';
import { documents, esignDb } from '@/integrations/esign';
import { hubPost } from './session';
import { facts } from './facts';

// The minute tick: one endpoint the server's scheduler calls every minute. Each job says how often it runs; one
// failing job never stops the next, and every run is logged (three failures in a row tell the Admins).
interface Claimed {
  rows: Array<{ id: string; to_address: string; subject: string; html: string; body_text: string; category: string; attempts: number; unsubscribe_url: string | null; template: string | null; vars: Record<string, unknown>; reply_to: string | null }>;
  suppressed: string[]; unsubscribed: string[]; ses_used_today: number; resend_used_today: number;
  settings: { from_name: string; from_address: string; ses_enabled: boolean; transactional_fallback: boolean; ses_daily_cap: number; resend_daily_cap: number; quiet_from: number; quiet_until: number };
}
/** Sent mail in a local or test run (EMAIL_PROVIDER=fake): kept in memory so a test can read it, never on the network. */
export const fakeMail = new FakeSender();

function senders(): Senders {
  if (env.emailProvider === 'fake') return { ses: fakeMail, resend: fakeMail };
  const ses = sesConfig((k) => process.env[k]);
  return { ...(ses ? { ses: sesSender(ses) } : {}), ...(env.resendKey ? { resend: resendSender(env.resendKey) } : {}) };
}
const torontoOffsetMinutes = (now: Date): number => {
  const local = new Date(now.toLocaleString('en-US', { timeZone: 'America/Toronto' }));
  const utc = new Date(now.toLocaleString('en-US', { timeZone: 'UTC' }));
  return Math.round((local.getTime() - utc.getTime()) / 60_000);
};

export async function sendOutbox(now = new Date()): Promise<{ sent: number; held: number; failed: number }> {
  const c = await server<Claimed>('outbox_claim', { limit: 50 });
  if (!c.rows.length) return { sent: 0, held: 0, failed: 0 };
  const f = await facts();
  const brand = { name: f.business_name, origin: env.siteOrigin, phone: f.support_phone, email: f.support_email, legalName: f.legal_name, address: f.mailing_address, tagline: f.tagline };
  const subjects = new Map<string, string>();
  const rows: OutboxRow[] = [];
  const unrendered: string[] = [];
  for (const r of c.rows) {
    const m = r.template ? renderEmail(r.template, r.vars, brand, r.unsubscribe_url) : { subject: r.subject, html: r.html, text: r.body_text };
    // a row with no template, or a category the routing does not know, is failed and never sent
    if (!m || !m.subject || !isMessageCategory(r.category)) { unrendered.push(r.id); continue; }
    subjects.set(r.id, m.subject);
    rows.push({ id: r.id, to: r.to_address, subject: m.subject, html: m.html, text: m.text, category: r.category, attempts: r.attempts, unsubscribeUrl: r.unsubscribe_url ?? undefined, replyTo: r.reply_to ?? undefined });
  }
  const out = await runOutbox(rows, `${c.settings.from_name} <${c.settings.from_address}>`, senders(), {
    now: now.getTime(), suppressed: new Set(c.suppressed), sesUsedToday: c.ses_used_today, sesDailyCap: c.settings.ses_daily_cap, sesEnabled: c.settings.ses_enabled,
    // routing by category (kit): client, account and staff mail through Amazon SES, marketing through Resend only
    unsubscribed: new Set(c.unsubscribed), transactionalFallback: c.settings.transactional_fallback, resendUsedToday: c.resend_used_today, resendDailyCap: c.settings.resend_daily_cap,
    quiet: { from: c.settings.quiet_from, until: c.settings.quiet_until, offsetMinutes: torontoOffsetMinutes(now) }
  });
  await server('outbox_result', { outcomes: [
    ...out.map((o) => ({ id: o.id, status: o.status, subject: subjects.get(o.id), ...('provider' in o ? { provider: o.provider, message_id: o.messageId } : {}), ...('error' in o ? { error: o.error } : {}), ...('retryAt' in o ? { retry_at: o.retryAt } : {}) })),
    ...unrendered.map((id) => ({ id, status: 'failed', error: 'no template or unknown category' }))
  ] });
  return { sent: out.filter((o) => o.status === 'sent').length, held: out.filter((o) => o.status === 'held' || o.status === 'retry').length, failed: out.filter((o) => o.status === 'failed').length + unrendered.length };
}

async function indexNow(): Promise<void> {
  const q = await server<{ key: string; origin: string; urls: string[] }>('indexnow_claim');
  if (!q.key || !q.urls.length) return;
  const host = new URL(q.origin).host;
  let ok = false, retry: string | null = null;
  try {
    const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ host, key: q.key, keyLocation: `${q.origin}/indexnow-key.txt`, urlList: q.urls }) });
    ok = r.status === 200 || r.status === 202;
    retry = r.headers.get('retry-after');
  } catch { ok = false; }
  await server('indexnow_result', { ok, retry_after: retry && /^\d+$/.test(retry) ? retry : '', urls: q.urls });
}

async function siteCheck(): Promise<void> {
  const h = await server<{ db_schema: string }>('health');
  await server('site_check_record', { ok: Boolean(h.db_schema), detail: h.db_schema ? '' : 'database' });
}

/** Urgent client texts (a failed card, crew on the way, job done, a job we cancelled, the second invoice reminder) go
 *  out on the shared line through the hub, which keeps quiet hours and STOP for every business. Without the hub's
 *  text gateway they wait, and after a day they are dropped (the email always went). */
export async function sendTexts(): Promise<{ sent: number }> {
  const due = await server<Array<{ id: string; to_phone: string; template: string; vars: Record<string, unknown> }>>('text_claim', {});
  if (!due.length) return { sent: 0 };
  const outcomes: Array<{ id: string; status: string; error?: string }> = [];
  for (const t of due) {
    const body = URGENT_TEXT[t.template]?.(t.vars ?? {}, env.siteOrigin);
    if (!body) { outcomes.push({ id: t.id, status: 'failed', error: 'no text for this notice' }); continue; }
    try {
      const r = (await hubPost('/internal/v1/comms/text', { to: t.to_phone, body, kind: 'transactional', idempotency_key: `cleanguys:${t.id}` })) as { data?: { id?: string; refused?: string } } | null;
      if (r?.data?.id) outcomes.push({ id: t.id, status: 'sent' });
      else outcomes.push({ id: t.id, status: r?.data?.refused && r.data.refused !== 'quiet_hours' ? 'failed' : 'retry', error: r?.data?.refused ?? 'no answer' });
    } catch (e) { outcomes.push({ id: t.id, status: 'retry', error: e instanceof Error ? e.message.slice(0, 120) : 'hub not reached' }); }
  }
  await server('text_result', { outcomes });
  return { sent: outcomes.filter((o) => o.status === 'sent').length };
}

/** Signed service agreements: the PDF copy with its certificate, made after the signature so nobody waits for it. */
const pdfJobs = () => runPdfJobs(esignDb, { signed_copy: signedCopyHandler(esignDb, documents(), { verifyUrl: `${env.siteOrigin}/terms` }) });

export const JOBS: readonly Job[] = [
  { name: 'texts', every: 1, run: () => sendTexts() },
  { name: 'pdf_jobs', every: 1, run: pdfJobs },
  { name: 'quote_followups', every: 60, run: () => server('job_quote_followups') },
  { name: 'staff_digest', every: 30, run: () => server('job_staff_digest') },
  { name: 'balance_chase', dailyAt: '10:05', run: () => server('job_balance_chase') },
  { name: 'outbox', every: 1, run: () => sendOutbox() },
  { name: 'request_waiting', every: 1, run: () => server('job_request_waiting') },
  { name: 'site_check', every: 5, run: siteCheck },
  { name: 'indexnow', every: 5, run: indexNow },
  { name: 'seo_stats', every: 60, run: () => server('job_seo_stats') },
  { name: 'visitor_purge', dailyAt: '03:10', run: () => server('job_visitor_purge') },
  { name: 'rate_purge', dailyAt: '03:20', run: () => server('job_rate_purge') },
  { name: 'game_purge', dailyAt: '03:30', run: () => server('job_game_purge') }
];

export async function runTick(now = new Date()) {
  const results = await tick(JOBS, now, torontoOffsetMinutes(now));
  // quiet minutes are not logged; a failure always is
  const worth = results.filter((r) => !r.ok || !['request_waiting', 'texts', 'pdf_jobs'].includes(r.name));
  if (worth.length) await server('job_log', { runs: worth }).catch(() => {});
  return results;
}
