import { amountText } from '@almash/kit/native-app/typing';
import { adminArchive, adminRead, adminSaveDocument, adminSaveInvestor, adminSendLink, adminVersionGet, longDate, shownKinds, versionLine, type AdminResult } from '@almash/kit/investor';
import { auditQuiet, auditWho, auditWords } from '@almash/kit/audit';
import { isoDay } from '@almash/kit/time';
import { learnError, parseAdminChange, scenesText, type DeckUpdate } from '@almash/kit/learn';
import { crawlerVerdict, healSections, type HealStatus } from '@almash/kit/heal';
import type { EmailRuleRow } from '@almash/kit/ui';
import type { ReplyChannelRow } from '@almash/kit/reply-watch/model';
import { door, server, type DoorCall } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';
import { settingText } from '@/features/admin/setting-text';
import { ADMIN_COPY, ADMIN_NAV, JOB_FILTERS, JOB_STATUSES, jobChoices, sitePlanLine, sitesSub, staffAccessSub, type SitePlanRow } from '@/features/admin/copy';
import { dueWords, type FilesKept } from '@/features/admin/files-kept';
import { stuckPayout, type StuckPayout } from '@/features/admin/payouts';
import { AG, AGAIN, agreementsForApp, type Agreements } from '@/features/agreements/model';
import { basisParams, messageParams, OUTREACH, outreachForApp, outreachWords, type Outreach } from '@/features/subs/program';
import { dollars } from '@/lib/money';
import { adminCustomers, adminDashboard, adminFinancials, adminFleetFee, adminFleets, adminInvoiceStatus, adminInvoices, adminJob, adminJobMessage, adminJobSave, adminJobs, adminServiceSave, adminServices } from '@/features/admin/legacy';
import { learn } from '@/features/learn/server';
import { tokenHash } from '@/server/sub';
import { newView } from '@/server/view-as';
import { investorDeps } from '@/server/investor';
import { deck } from '@/content/deck';
import updates from '@/content/deck-updates.json';
import type { MobileRoute } from '../contract';
import { done, fail, type MobileCtx, type MobileModule } from '../respond';
import { staffDoor, type AppStaff } from './staff';
import { confirmStep, echo } from './confirm';

interface AuditRow { id: number; at: string; actor: string; action: string; subject: string | null }

// The Admin portal in the native app (REQ-094; site: /admin/**). Every route is for a signed-in Admin with the second
// step (staffDoor with admin: true, as the site's requireAdmin). Reads and writes are the site pages' own: the door reads
// and actions of src/server/actions (same names, parameters and words), the kit's investor, academy and self-healing
// calls with the Admin's id, and the shared functions of src/features/admin/legacy.ts for the older pages. The words of
// each page come with its data from src/features/admin/copy.ts, which the site pages read too.

type P = Record<string, unknown>;
const obj = (b: unknown): P => (b && typeof b === 'object' && !Array.isArray(b) ? (b as P) : {});
const str = (p: P, k: string, n = 300) => (typeof p[k] === 'string' ? (p[k] as string).trim().slice(0, n) : typeof p[k] === 'number' || typeof p[k] === 'boolean' ? String(p[k]) : '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const id = (p: P, k = 'id') => { const v = str(p, k, 40); return UUID.test(v) ? v : ''; };
const GRACE = 'Admin changes and money actions wait until the sign-in service answers again.';
/** A form for the kit's server functions, which read FormData as the website's forms send it. */
const form = (o: Record<string, string | Blob | undefined>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) if (v !== undefined) f.set(k, v); return f; };

// ------------------------------------------------------------------ reads: one per page, with the page's words
/** The investor library and people as the site's Admin > Investors shows them, with each line's words ready. */
async function investors(me: AppStaff) {
  const d = await adminRead(investorDeps(), me.id);
  return {
    kinds: shownKinds(d.library, true).map((k) => ({ key: k.key, label: k.label, items: k.items.map((i) => ({ id: i.id, title: i.title, archived: Boolean(i.archived), version: i.version, line: versionLine(i),
      history: (i.history ?? []).map((h) => ({ id: h.id, line: `Version ${h.version}, ${longDate(isoDay(h.created_at))}${h.uploaded_by ? `, ${h.uploaded_by}` : ''}${h.note ? `: ${h.note}` : ''}` })) })) })),
    investors: d.investors.map((v) => ({ id: v.id, name: v.name, email: v.email, status: v.status, seen: v.last_seen_at ? `last seen ${longDate(isoDay(v.last_seen_at))}` : 'not signed in yet' }))
  };
}

export const READS: Record<string, (me: AppStaff, p: P) => Promise<unknown>> = {
  nav: async () => ({ nav: ADMIN_NAV }),
  dashboard: async (me) => ({ ...(await adminDashboard(me)), copy: ADMIN_COPY.dashboard }),
  jobs: async (me, p) => {
    const status = str(p, 'status', 20);
    return { rows: await adminJobs(me, { status: (JOB_FILTERS as readonly string[]).includes(status) && status ? status : undefined, fleet: id(p, 'fleet') || undefined }), filters: JOB_FILTERS, copy: ADMIN_COPY.jobs };
  },
  job: async (me, p) => { const j = id(p) ? await adminJob(me, id(p)) : null; return j ? { ...j, statuses: jobChoices(j.job.status), copy: ADMIN_COPY.job } : null; },
  customers: async (me) => ({ rows: await adminCustomers(me), copy: { ...ADMIN_COPY.customers, see: ADMIN_COPY.look.see } }),
  merges: async (me, p) => ({ ...(await door<P>(me, 'admin_read', 'account_merges', { q: str(p, 'q', 80) })), copy: ADMIN_COPY.merge }),
  mergePreview: async (me, p) => ({ ...(await door<P>(me, 'admin_read', 'account_merge_preview', { keep: id(p, 'keep'), gone: id(p, 'gone') })), copy: ADMIN_COPY.merge }),
  financials: async (me) => ({ ...(await adminFinancials(me)), copy: ADMIN_COPY.financials }),
  fleets: async (me) => ({ ...(await adminFleets(me)), copy: ADMIN_COPY.fleets }),
  invoices: async (me) => ({ rows: await adminInvoices(me), copy: ADMIN_COPY.invoices }),
  services: async (me) => ({ rows: await adminServices(me), copy: ADMIN_COPY.services, rates: await door(me, 'admin_read', 'quote_rates') }),
  audit: async (me, p) => {
    const [all, people] = await Promise.all([door<AuditRow[]>(me, 'admin_read', 'audit', { actor: id(p, 'actor') }), door(me, 'admin_read', 'staff')]);
    const rows = all.filter((r) => !auditQuiet(r.action, r.subject)).map((r) => { const w = auditWords(r.action, r.subject); return { ...r, actor: auditWho(r.actor), action: w.what, subject: w.on || null }; });
    return { rows, people, copy: ADMIN_COPY.audit };
  },
  logs: async (me) => ({ ...(await door<P>(me, 'admin_read', 'logs')), copy: ADMIN_COPY.logs }),
  payouts: async (me) => {
    const d = await door<P & { failed: StuckPayout[] }>(me, 'admin_read', 'payout_approvals');
    return { ...d, failed: d.failed.map((f) => ({ ...f, ...stuckPayout(f) })), copy: ADMIN_COPY.payouts };
  },
  settings: async (me) => {
    const [settings, legal, emailRules] = await Promise.all([door<Array<{ value: unknown }>>(me, 'admin_read', 'settings'), door(me, 'admin_read', 'legal'), server<EmailRuleRow[]>('kit_admin_email_rules_read', { p_by: me.id })]);
    // a list or a table goes as the text its box shows, also for the apps installed before 0132
    return { settings: settings.map((s) => (typeof s.value === 'object' && s.value !== null ? { ...s, value: settingText(s.value) } : s)), legal, emailRules, copy: ADMIN_COPY.settings };
  },
  sites: async (me) => {
    const d = await door<{ fee_pct: number; root: string; domain_price_cents: number; grace_days: number; rows: SitePlanRow[] }>(me, 'admin_read', 'wl_sites');
    return { ...d, rows: d.rows.map((x) => ({ ...x, plan_line: sitePlanLine(x) })), sub: sitesSub(d.fee_pct, d.root, dollars(d.domain_price_cents), d.grace_days), copy: ADMIN_COPY.sites };
  },
  staff_access: async (me) => { const d = await door<{ days: number }>(me, 'admin_read', 'staff_access'); return { ...d, sub: staffAccessSub(d.days), copy: ADMIN_COPY.staffAccess }; },
  agreements: async (me, p) => { const kind = str(p, 'kind', 60); return agreementsForApp(await door<Agreements>(me, 'admin_read', 'agreements', { kind: /^[a-z_]{2,60}$/.test(kind) ? kind : '' })); },
  outreach: async (me) => outreachForApp(await door<Outreach>(me, 'admin_read', 'outreach')),
  replyChannels: async (me) => ({ rows: await door<ReplyChannelRow[]>(me, 'admin_read', 'reply_channels'), copy: ADMIN_COPY.replyChannels }),
  files: async (me) => { const d = await door<FilesKept>(me, 'admin_read', 'files_kept'); return { ...d, line: dueWords(d), copy: ADMIN_COPY.files }; },
  lens: async (me) => ({ overview: await door(me, 'staff_read', 'lens', { name: 'lens_overview', p: { days: 7 } }), copy: ADMIN_COPY.lens }),
  heal: async (me) => {
    const status = await server<HealStatus>('kit_heal_status', { p_by: me.id });
    return { ...status, ...healSections(status), verdict: status.crawlers ? crawlerVerdict(status.crawlers) : null };
  },
  academy: async (me) => {
    const d = await learn.admin(me.id);
    return { ...d, sections: d.sections.map((s) => ({ ...s, lessons: s.lessons.map((l) => ({ ...l, text: scenesText(l.scenes) })) })) };
  },
  deck: async () => ({ deck, updates: updates as DeckUpdate[] }),
  investors
};

// ------------------------------------------------------------------ actions: the pages' forms, by name
type Out = { message: string; look?: { key: string; kind: string; name: string; ends_at: string } } | { refused: string };
const said = (r: AdminResult): Out => (r.ok ? { message: r.message } : { refused: r.message });
const doorAct = async <C extends DoorCall>(me: AppStaff, call: C, name: DoorNames[C], p: P, words: string): Promise<Out> => { await door(me, call, name, p); return { message: words }; };
const legacy = (why: string | null, words: string): Out => (why ? { refused: why } : { message: words });
/** The setting's value as the site's form sends it: true or false, a number, empty for nothing (when allowed), else text. */
export function settingValue(raw: string, nullable: boolean): unknown {
  if (raw === 'true' || raw === 'false') return raw === 'true';
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  if (raw === '' && nullable) return null;
  return raw;
}
const money = (s: string) => { const n = Number(s); return s !== '' && Number.isFinite(n) && n >= 0 && n < 1e7 ? n : null; };
/** What the Admin confirms before a payout action runs (confirm.ts): the amount from the database, or the switch's new state. */
type Ask = { value: string; words: string } | Response;
const stuckAsk = (cancel: boolean) => async (me: AppStaff, p: P): Promise<Ask> => {
  const d = await door<{ failed?: StuckPayout[] }>(me, 'admin_read', 'payout_approvals');
  const f = (d?.failed ?? []).find((x) => x.id === str(p, 'id', 40));
  if (!f) return fail('That payout can no longer be changed. Pull down to see it.', 'not_found', 404);
  const tick = cancel ? stuckPayout(f).cancelTick : stuckPayout(f).releaseTick;
  if (tick && p.checked !== true) return fail(`Turn this on first, once it is true: ${tick}.`, 'refused', 422);
  const what = `the payout of ${dollars(f.amount_cents)}${f.company ? ` to ${f.company}` : ''}`;
  return { value: echo(f.amount_cents), words: cancel ? `Cancel ${what}? It is not paid.` : `Release ${what}? It waits for an approval again.` };
};
export const CONFIRMS: Record<string, (me: AppStaff, p: P) => Promise<Ask>> = {
  approvePayout: async (me, p) => {
    const d = await door<{ waiting?: Array<{ id: string; amount_cents: number; company?: string | null }> }>(me, 'admin_read', 'payout_approvals');
    const w = (d?.waiting ?? []).find((x) => x.id === str(p, 'id', 40));
    if (!w) return fail('That payout is not waiting for approval.', 'not_found', 404);
    return { value: echo(w.amount_cents), words: `Approve the payout of ${dollars(w.amount_cents)}${w.company ? ` to ${w.company}` : ''}? It is sent through Airwallex after the hold.` };
  },
  releasePayout: stuckAsk(false),
  cancelPayout: stuckAsk(true),
  switchFiles: async (_me, p) => (str(p, 'on', 5) === 'true'
    ? { value: str(p, 'seen', 9), words: `Delete ${str(p, 'seen', 9)} files past their keep time, and later ones on time? They cannot be brought back.` }
    : { value: 'off', words: 'Stop deleting? Every file stays.' }),
  switchPayouts: async (_me, p) => (str(p, 'on', 5) === 'true'
    ? { value: 'on', words: 'Turn payouts on? Approved payouts start to go out through Airwallex.' }
    : { value: 'off', words: 'Turn payouts off? Nothing more is sent until they are turned on again.' })
};
const MAX_PDF_B64 = 28_000_000;

export const ACTS: Record<string, (me: AppStaff, p: P) => Promise<Out>> = {
  // /admin/jobs/[id]: the Admin controls, a message to the job, an invoice for a completed job
  jobSave: async (me, p) => {
    const jobId = id(p, 'job_id'); const status = str(p, 'status', 20); const fleet = str(p, 'fleet_id', 40);
    if (!jobId) return { refused: ADMIN_COPY.job.notFound };
    if (!(JOB_STATUSES as readonly string[]).includes(status)) return { refused: 'Choose a status.' };
    if (fleet && !UUID.test(fleet)) return { refused: 'Choose a crew.' };
    return legacy(await adminJobSave(me, jobId, { status, fleet_id: fleet, internal_notes: str(p, 'internal_notes', 4000) }), 'Saved.');
  },
  jobMessage: async (me, p) => {
    const jobId = id(p, 'job_id'); const message = str(p, 'message', 2000);
    if (!jobId) return { refused: ADMIN_COPY.job.notFound };
    if (!message) return { refused: 'Write the message first.' };
    return legacy(await adminJobMessage(me, jobId, message), 'Sent.');
  },
  jobInvoice: (me, p) => doorAct(me, 'staff_do', 'invoice_make', { job_id: id(p, 'job_id') }, 'Invoice made and emailed to the client.'),
  // /admin/invoices
  invoiceStatus: async (me, p) => (id(p) ? legacy(await adminInvoiceStatus(me, id(p), str(p, 'status', 10)), 'Saved.') : { refused: 'That invoice was not found.' }),
  // /admin/fleets: a crew's fee, or turn a crew back on or suspend it (sub_status, the staff portal's rule: a suspension needs a reason)
  fleetSave: async (me, p) => {
    const fleetId = id(p); if (!fleetId) return { refused: 'That crew was not found.' };
    if (p.status !== undefined) {
      const status = str(p, 'status', 20); const reason = str(p, 'reason', 300);
      if (status !== 'active' && status !== 'suspended') return { refused: 'Choose turn on or suspend.' };
      if (status === 'suspended' && reason.length < 3) return { refused: 'Write the reason. It goes to the company.' };
      return doorAct(me, 'staff_do', 'sub_status', { id: fleetId, status, reason }, 'Saved. The company is told.');
    }
    const fee = str(p, 'platform_fee_pct', 6);
    if (!/^\d{1,3}$/.test(fee) || Number(fee) > 100) return { refused: 'Write the fee as a whole percent, 0 to 100.' };
    return legacy(await adminFleetFee(me, fleetId, fee), 'Saved.');
  },
  // /admin/fleets: answer an application (server/actions/subs-staff.ts decideApplication, the same sub_decide rule as the staff portal)
  applicationDecide: async (me, p) => {
    const fleetId = id(p); const approve = str(p, 'decision', 10) === 'approve'; const reason = str(p, 'reason', 500);
    if (!fleetId) return { refused: 'That application was not found.' };
    if (str(p, 'decision', 10) !== 'approve' && str(p, 'decision', 10) !== 'decline') return { refused: 'Choose approve or decline.' };
    if (!approve && reason.length < 3) return { refused: 'Write the reason. It goes to the applicant.' };
    return doorAct(me, 'staff_do', 'sub_decide', { id: fleetId, approve, reason }, approve ? 'Approved. The company is emailed to set up its account.' : 'Declined. The company is emailed the reason.');
  },
  // "See their account" (server/actions/view-as.ts): the key goes to this phone only, and the app sends it in place of its own sign-in
  seeAccount: async (me, p) => {
    const { key, hash } = newView();
    const v = await door<{ kind: string; name: string; ends_at: string }>(me, 'admin_do', 'view_as_start', { kind: str(p, 'kind', 10), id: id(p), token_sha256: hash, sid: me.sid });
    return { message: `You are looking at ${v.name}'s account.`, look: { key: `cgv_${key}`, kind: v.kind, name: v.name, ends_at: v.ends_at } };
  },
  stopLook: async (_me, p) => { await server('view_as_end', { token_sha256: tokenHash(str(p, 'key', 60).replace(/^cgv_/, '')) }); return { message: 'Closed.' }; },
  // /admin/merge (server/actions/merge.ts)
  merge: (me, p) => doorAct(me, 'admin_do', 'account_merge', { keep: id(p, 'keep'), gone: id(p, 'gone'), fingerprint: str(p, 'fingerprint', 64) }, ADMIN_COPY.merge.done),
  mergeUndo: (me, p) => doorAct(me, 'admin_do', 'account_merge_undo', { id: id(p) }, ADMIN_COPY.merge.undone),
  // /admin/services: the price, its unit and whether the site offers a service
  serviceSave: async (me, p) => {
    const slug = str(p, 'id', 60); const price = str(p, 'base_price_cad', 12);
    if (!/^[a-z][a-z0-9-]{1,59}$/.test(slug)) return { refused: 'That service was not found.' };
    if (price && !money(price)) return { refused: 'Write the price in dollars, like 150.' };
    return legacy(await adminServiceSave(me, slug, { price: money(price), unit: str(p, 'unit', 40), active: p.active === true || p.active === 'true' }), 'Saved.');
  },
  // /admin/settings (src/server/actions/staff.ts saveSetting, approveLegal; heal.ts emailRuleSet)
  saveSetting: (me, p) => doorAct(me, 'admin_do', 'setting_set', { key: str(p, 'key', 80), value: settingValue(str(p, 'value', 4000), str(p, 'nullable', 1) === '1') }, 'Setting saved.'),
  approveLegal: (me, p) => doorAct(me, 'admin_do', 'legal_approve', { slug: str(p, 'slug', 60), version: Number(str(p, 'version', 6) || 0) }, 'Approved.'),
  emailRule: async (me, p) => { await server('kit_admin_email_rule_set', { p_by: me.id, p: { template: str(p, 'template', 80), mode: str(p, 'mode', 10) || null } }); return { message: 'Saved.' }; },
  // /admin/staff-access
  restoreStaff: (me, p) => doorAct(me, 'admin_do', 'staff_restore', { staff_id: str(p, 'staff_id', 40) }, 'Access restored. They were emailed.'),
  // /admin/payouts (subs-staff.ts)
  switchFiles: (me, p) => doorAct(me, 'admin_do', 'files_switch', { on: str(p, 'on', 5) === 'true', seen: str(p, 'seen', 9) }, str(p, 'on', 5) === 'true' ? 'On. Files past their keep time go in the next hours.' : 'Off. Nothing is deleted.'),
  endFileHold: (me, p) => doorAct(me, 'admin_do', 'file_hold_end', { id: id(p), reason: str(p, 'reason') }, 'The hold is over. The files follow their keep time again.'),
  switchPayouts: (me, p) => doorAct(me, 'admin_do', 'payout_switch', { on: str(p, 'on', 5) === 'true' }, 'Saved.'),
  verifyPayoutBank: (me, p) => doorAct(me, 'admin_do', 'payout_bank_verify', { id: str(p, 'id', 40) }, 'Verified.'),
  releasePayout: (me, p) => doorAct(me, 'admin_do', 'payout_release', { id: str(p, 'id', 40), checked: p.checked === true }, 'Released. Approve it to send it again.'),
  cancelPayout: (me, p) => doorAct(me, 'admin_do', 'payout_cancel', { id: str(p, 'id', 40), reason: str(p, 'reason', 300), checked: p.checked === true }, 'Cancelled.'),
  approvePayout: (me, p) => doorAct(me, 'admin_do', 'payout_approve', { id: str(p, 'id', 40) }, 'Approved. It is sent through Airwallex after the hold.'),
  // /admin/sites (subs-staff.ts saveSite, saveFloor)
  saveSite: (me, p) => {
    const q: P = { fleet_id: str(p, 'fleet_id', 40) };
    if (p.fee_pct !== undefined) q.fee_pct = str(p, 'fee_pct', 6);
    if (str(p, 'status', 10)) { q.status = str(p, 'status', 10); q.reason = str(p, 'reason', 300); }
    return doorAct(me, 'admin_do', 'wl_site', q, 'Saved.');
  },
  sitePlan: (me, p) => {
    const on = str(p, 'do', 5) === 'grant';
    return doorAct(me, 'admin_do', 'wl_plan', { fleet_id: str(p, 'fleet_id', 40), do: on ? 'grant' : 'end', until: str(p, 'until', 10), note: str(p, 'note', 300) }, on ? ADMIN_COPY.sites.proOn : ADMIN_COPY.sites.proOff);
  },
  saveFloor: async (me, p) => {
    const raw = amountText(str(p, 'floor', 12));
    if (raw && !/^\d{1,6}(\.\d{1,2})?$/.test(raw)) return { refused: 'Write the minimum price in dollars, like 150.' };
    return doorAct(me, 'admin_do', 'service_save', { slug: str(p, 'slug', 60), wl_floor_cents: raw ? String(Math.round(Number(raw) * 100)) : '' }, 'Minimum price saved.');
  },
  // /admin/agreements (subs-staff.ts): the text goes on untouched, the words of an agreement are kept exactly
  saveAgreement: (me, p) => doorAct(me, 'admin_do', 'agreement_draft_save', { kind: str(p, 'kind', 60), title: str(p, 'title', 200), body: typeof p.body === 'string' ? p.body : '', seen: str(p, 'seen', 60) }, AG.saved),
  dropAgreement: (me, p) => doorAct(me, 'admin_do', 'agreement_draft_drop', { kind: str(p, 'kind', 60) }, AG.dropped),
  publishAgreement: (me, p) => doorAct(me, 'admin_do', 'agreement_publish', { kind: str(p, 'kind', 60), seen: str(p, 'seen', 60), read: str(p, 'read', 5) === 'true' }, AG.published),
  askAgain: (me, p) => doorAct(me, 'admin_do', 'agreement_again', { what: str(p, 'what', 1000), due_on: str(p, 'due_on', 10) }, AGAIN.sent),
  askAgainStop: (me, p) => doorAct(me, 'admin_do', 'agreement_again_cancel', { id: str(p, 'id', 40) }, AGAIN.cancelled),
  // /staff/supplier-prices, for an Admin: write to new crew companies, one message at a time
  outreachBasis: (me, p) => doorAct(me, 'admin_do', 'outreach_basis', basisParams((k, n) => str(p, k, n)), OUTREACH.basisDone),
  outreachSave: (me, p) => doorAct(me, 'admin_do', 'outreach_save', messageParams((k, n) => str(p, k, n)), OUTREACH.saved),
  outreachApprove: (me, p) => doorAct(me, 'admin_do', 'outreach_approve', { id: str(p, 'id', 40), seen: str(p, 'seen', 60) }, OUTREACH.sent),
  outreachDo: (me, p) => doorAct(me, 'admin_do', 'outreach_do', { id: str(p, 'id', 40), do: str(p, 'do', 10), note: str(p, 'note', 500) }, outreachWords(str(p, 'do', 10))),
  // /admin/self-healing (heal.ts)
  healResolve: async (me, p) => { await server('kit_heal_resolve', { p_by: me.id, p: { incident: str(p, 'incident', 40), note: str(p, 'note', 1000) } }); return { message: 'Resolved.' }; },
  healSaveFix: async (me, p) => { await server('kit_heal_save_fix', { p_by: me.id, p: { incident: str(p, 'incident', 40), action: str(p, 'action', 80) } }); return { message: 'Saved to the fix library and resolved.' }; },
  healToggle: async (me, p) => { const on = str(p, 'enabled', 5) === 'true'; await server('kit_heal_playbook_toggle', { p_by: me.id, p: { id: str(p, 'id', 40), enabled: on } }); return { message: on ? 'Switched on.' : 'Switched off.' }; },
  // /admin/academy (features/learn/actions.ts learnSetup)
  academySave: async (me, p) => {
    const change = parseAdminChange(form(Object.fromEntries(['op', 'slug', 'id', 'title', 'blurb', 'scenes', 'pass_pct', 'gate', 'prompt', 'options', 'answer', 'explain'].map((k) => [k, p[k] === undefined ? undefined : str(p, k, 8000)]))));
    if (!change) return { refused: 'That change was not understood.' };
    try { await learn.save(me.id, change); } catch (e) { return { refused: learnError(e) }; }
    return { message: 'Saved.' };
  },
  // /admin/investors (server/actions/investor.ts, kit investor)
  investorSave: async (me, p) => said(await adminSaveInvestor(investorDeps(), me.id, form({ id: str(p, 'id', 40) || undefined, ...Object.fromEntries(['name', 'email', 'status', 'note'].filter((k) => p[k] !== undefined).map((k) => [k, str(p, k, 500)])) }))),
  investorLink: async (me, p) => said(await adminSendLink(investorDeps(), me.id, form({ id: str(p, 'id', 40), name: str(p, 'name', 120) }))),
  investorArchive: async (me, p) => said(await adminArchive(investorDeps(), me.id, form({ item: str(p, 'item', 40), archived: str(p, 'archived', 5) }))),
  investorDocument: async (me, p) => {
    const b64 = typeof p.pdf === 'string' ? p.pdf : '';
    if (b64.length > MAX_PDF_B64) return { refused: 'The PDF must be under 20 MB.' };
    const file = b64 ? new File([Buffer.from(b64, 'base64')], 'document.pdf', { type: 'application/pdf' }) : undefined;
    return said(await adminSaveDocument(investorDeps(), me.id, form({ item: str(p, 'item', 40) || undefined, kind: str(p, 'kind', 60), kind_label: str(p, 'kind_label', 60), title: str(p, 'title', 120), note: str(p, 'note', 500), link_url: str(p, 'link_url', 500), file })));
  }
};

async function read(me: AppStaff, raw: unknown): Promise<Response> {
  const name = str(obj(raw), 'name', 40);
  const fn = Object.hasOwn(READS, name) ? READS[name] : undefined;
  if (!fn) return fail('Not found.', 'not_found', 404);
  const d = await fn(me, obj(obj(raw).params));
  return d === null ? fail('That was not found.', 'not_found', 404) : done(d);
}
async function act(me: AppStaff, raw: unknown): Promise<Response> {
  const name = str(obj(raw), 'name', 40);
  const fn = Object.hasOwn(ACTS, name) ? ACTS[name] : undefined;
  if (!fn) return fail('Not found.', 'not_found', 404);
  // while the hub is silent nothing an Admin changes runs: settings, roles and access, money, everything on this list
  if (me.grace) return fail(GRACE, 'refused', 503);
  const p = obj(obj(raw).params);
  const ask = Object.hasOwn(CONFIRMS, name) ? await CONFIRMS[name]!(me, p) : null;
  if (ask instanceof Response) return ask;
  if (ask) { const stop = await confirmStep({ action: name, staff: me.id, params: p, value: ask.value, words: ask.words }); if (stop) return stop; }
  const r = await fn(me, p);
  return 'refused' in r ? fail(r.refused, 'refused', 422) : done(r);
}
/** One version of an investor document for an Admin: the site's own route decides (a 5-minute signed link, or the deck's link). */
async function version(me: AppStaff, raw: unknown): Promise<Response> {
  const v = id(obj(raw)); if (!v) return fail('That document was not found.', 'not_found', 404);
  const d = investorDeps();
  const r = await adminVersionGet(d, me.id, v);
  const to = r.headers.get('location');
  if (r.status !== 303 || !to) return fail('That document was not found.', 'not_found', 404);
  const pdf = to.startsWith('/');
  return done({ kind: pdf ? 'pdf' : 'link', url: pdf ? `${d.brand.origin}${to}` : to });
}

const r = (path: string, perMinute: number, what: string): MobileRoute => ({ method: 'POST', path, auth: 'module', perMinute, what });
const R = {
  read: r('/admin/read', 120, 'Admin: one of the Admin pages\' reads, by name'),
  act: r('/admin/act', 60, 'Admin: one of the Admin pages\' actions, by name'),
  version: r('/admin/investors/version', 20, 'Admin: open one version of an investor document')
};

export const mobileModule: MobileModule = {
  routes: Object.values(R),
  async handle(ctx: MobileCtx) {
    const { route, body } = ctx;
    if (route === R.read) return staffDoor(ctx, (me) => read(me, body), { admin: true });
    if (route === R.act) return staffDoor(ctx, (me) => act(me, body), { admin: true });
    if (route === R.version) return staffDoor(ctx, (me) => version(me, body), { admin: true });
    return fail('Not found.', 'not_found', 404);
  }
};
