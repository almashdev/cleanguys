import { dollars, longDay } from '@/lib/money';

// The crew company program (0260 to 0263): pay terms, commission and invitations. The website and the app read the same
// words and send the same values; the database checks every rule.
type Get = (key: string, max?: number) => string;

export interface PayTerms {
  kind: 'standard' | 'split' | 'rate'; value: number | null; tiers: Array<{ from: number; value: number }>; site_fee_bps: number | null; note: string | null;
  words: string[]; done: number; now: number | null; set_at: string | null; set_by: string | null;
  commission: { on: boolean; brought_by: string | null; name: string | null; bps: number; until: string | null } | null;
  suggested: string | null; staff: Array<{ id: string; name: string }> | null;
  before: Array<{ words: string[]; at: string; by: string | null }>;
}
export const PAY_KINDS: ReadonlyArray<readonly [string, string]> = [['standard', 'The standard share'], ['split', 'A share of the price'], ['rate', 'A set amount for each job']];
const pct = (bps: number | null) => (bps === null ? '' : String(bps / 100));
const money = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2));
/** The value as its form shows it: a percent for a share, dollars for an amount. */
export const payValue = (t: PayTerms, v: number | null) => (t.kind === 'split' ? pct(v) : t.kind === 'rate' ? money(v) : '');
export const TIERS = [1, 2, 3, 4, 5] as const;
/** The form as it opens: what is saved now, or who referred the company. */
export const payForm = (t: PayTerms): Record<string, string> => ({
  kind: t.kind, value: payValue(t, t.value), site_fee: pct(t.site_fee_bps), brought_by: t.commission?.brought_by ?? t.suggested ?? '', commission: t.commission?.bps ? pct(t.commission.bps) : '',
  commission_until: t.commission?.until ?? '', note: t.note ?? '',
  ...Object.fromEntries(TIERS.flatMap((n) => { const x = t.tiers[n - 1]; return [[`from_${n}`, x ? String(x.from) : ''], [`pay_${n}`, x ? payValue(t, x.value) : '']]; }))
});
export const payParams = (g: Get) => ({ id: g('id', 40), kind: g('kind', 10), value: g('value', 20), tiers: TIERS.map((n) => ({ from: g(`from_${n}`, 6), value: g(`pay_${n}`, 20) })), site_fee: g('site_fee', 8),
  brought_by: g('brought_by', 40), commission: g('commission', 8), commission_until: g('commission_until', 10), note: g('note', 500), tell: g('tell', 5) === 'true' });
/** Where the company stands today, for staff. */
export const payNow = (t: PayTerms) => (t.tiers.length && t.now !== null ? `Now: ${t.done} finished job${t.done === 1 ? '' : 's'} count${t.done === 1 ? 's' : ''}, so it gets ${t.kind === 'split' ? `${pct(t.now)} percent` : `$${money(t.now)} a job`}.` : '');
export const commissionLine = (t: PayTerms) => {
  const c = t.commission; if (!c?.brought_by || !c.bps) return '';
  return `${c.name ?? 'Staff'} brought it: ${pct(c.bps)} percent of what CleanGuys keeps${c.until ? ` until ${longDay(c.until)}` : ''}.${c.on ? '' : ' Nothing is recorded while commission is off in Settings.'}`;
};
export const PAY = {
  title: 'Pay terms', save: 'Save the pay terms', saved: 'Saved. It counts for every job it takes from now on.', change: 'Set or change them',
  hint: 'Jobs it took before keep their pay. An amount Dispatch types on an offer comes first.',
  value: 'Share (percent) or amount ($)', tier: (n: number) => `Step ${n}: from this many jobs`, tierPay: 'then this share or amount', tiers: 'More pay with more jobs (up to five steps)',
  siteFee: 'Fee on its own site (percent, empty for no change)', broughtBy: 'Who brought the company', nobody: 'Nobody', commission: 'Commission (percent of what CleanGuys keeps)', until: 'Last day of the commission (empty: no end)',
  note: 'Note for staff', tell: 'Email the company its pay terms', before: 'Earlier pay terms'
} as const;

export interface CommissionRow { id: string; job_id: string; job_number: string; company: string; who: string | null; cents: number; bps: number; at: string; paid_at: string | null }
export interface Commission { on: boolean; mine: CommissionRow[]; mine_owed_cents: number; all: CommissionRow[] | null; owed: Array<{ staff_id: string; name: string; cents: number; own: boolean }> | null }
/** What a payout earns for who brought the company when it is approved (0260). `own`: it is the reader's, so another person approves. */
export interface PayoutCommission { cents: number; name: string; own: boolean }
export const COMMISSION = {
  mine: 'Your commission', owed: 'Commission owed to staff', all: 'Every commission', none: 'No commission yet.', ownPaid: 'Your own, so another person marks it as paid.', ownPayout: 'It earns your own commission, so another person approves it.', earns: (c: PayoutCommission) => `Commission of ${dollars(c.cents)} for ${c.name}`, off: 'Commission is off. An Admin turns it on in Settings, Subcontractors.',
  state: (r: CommissionRow) => (r.paid_at ? 'paid with pay' : r.cents < 0 ? 'taken back' : 'owed'), paid: 'Marked as paid with pay.'
} as const;

// ------------------------------------------------------------------ writing to new companies
export interface OutreachMessage { id: string; subject: string; body: string; seen: string; state: 'draft' | 'waiting' | 'sent' | 'failed' | 'answered' | 'applied'; by: string | null; sent_at: string | null; approved_at: string | null; answered_at: string | null; answer: string | null; applied_at: string | null; fleet_id: string | null }
export interface OutreachRow { id: string; name: string; contact_name: string | null; email: string | null; phone: string | null; url: string | null; ours: string | null; stopped: boolean; block: string | null;
  basis: { basis: string; source: string; since: string; until: string | null; by: string | null } | null; messages: OutreachMessage[] }
export interface Outreach { on: boolean; not_ready: string | null; cap: number; today: number; day: string; subject: string; text: string; mailing_address: string; totals: { sent: number; answered: number; applied: number }; rows: OutreachRow[] }
/** Why we may write to an address (Canada's anti-spam law), in the words of the form. */
export const BASIS: ReadonlyArray<readonly [string, string]> = [['published', 'Their address is public on their own page'], ['given', 'They gave us their address'], ['inquiry', 'They asked us something in the last 6 months'], ['business', 'We worked together in the last 2 years'], ['express', 'They said we may write to them']];
export const basisLine = (b: NonNullable<OutreachRow['basis']>) => `${BASIS.find(([k]) => k === b.basis)?.[1] ?? b.basis}: ${b.source} (${longDay(b.since)}${b.by ? `, ${b.by}` : ''}).${b.until ? ` Counts until ${longDay(b.until)}.` : ''}`;
export const OUTREACH_STATE: Record<OutreachMessage['state'], string> = { draft: 'Draft', waiting: 'Waits to go out', sent: 'Sent', failed: 'Not sent', answered: 'Answered', applied: 'Applied' };
export const OUTREACH = {
  title: 'Write to new crew companies', sub: (o: Outreach) => `${o.today} of ${o.cap} messages today. In all: ${o.totals.sent} sent, ${o.totals.answered} answered, ${o.totals.applied} applied.`,
  empty: 'Add a company above as a Subcontractor, with its email address. Then you can write to it here.', stopped: 'Do not write: it asked us to stop, or email to it bounces.',
  basis: 'Why may we write to this address?', basisSave: 'Save the reason', basisChange: 'Change the reason', source: 'Where and how (a link, a name, a call)', since: 'The day it happened or you looked', refusal: 'The page does not say "no unsolicited email"',
  law: 'The law on email in Canada asks for a reason for each address, our name and mailing address, and a way to stop. The last three are in every message.',
  subject: 'Subject', text: 'Message', save: 'Save the draft', send: 'Send this message', drop: 'Throw it away', back: 'Take it back', answered: 'They answered', note: 'What they said', stop: 'Never write again',
  saved: 'Saved. Read it below, then send it.', sent: 'It goes out in a few minutes, in the daytime.', stopDone: 'Saved. We do not write to this address again.', done: 'Saved.', basisDone: 'Saved. You can write now.'
} as const;
export const basisParams = (g: Get) => ({ id: g('id', 40), basis: g('basis', 12), source: g('source', 500), since: g('since', 10), no_refusal: g('no_refusal', 5) === 'true' });
export const messageParams = (g: Get) => ({ id: g('id', 40), subject: g('subject', 120), body: g('body', 4000) });
export const outreachWords = (what: string) => (what === 'stop' ? OUTREACH.stopDone : OUTREACH.done);

// ------------------------------------------------------------------ the same, for the phone app: words and fields ready to show
type AppField = { k: string; label: string; type?: 'money' | 'int' | 'date' | 'select' | 'switch'; options?: ReadonlyArray<readonly [string, string]>; init?: string; max?: number };
/** The pay terms for the app. Only an Admin gets the fields of the form. */
export const payForApp = (t: PayTerms, admin: boolean) => {
  const f = payForm(t);
  const fields: AppField[] = [
    { k: 'kind', label: PAY.title, type: 'select', options: PAY_KINDS, init: f.kind }, { k: 'value', label: PAY.value, type: 'money', init: f.value, max: 20 },
    ...TIERS.flatMap((n): AppField[] => [{ k: `from_${n}`, label: PAY.tier(n), type: 'int', init: f[`from_${n}`], max: 4 }, { k: `pay_${n}`, label: PAY.tierPay, type: 'money', init: f[`pay_${n}`], max: 20 }]),
    { k: 'site_fee', label: PAY.siteFee, type: 'money', init: f.site_fee, max: 8 },
    { k: 'brought_by', label: PAY.broughtBy, type: 'select', options: [['', PAY.nobody], ...(t.staff ?? []).map((s) => [s.id, s.name] as const)], init: f.brought_by },
    { k: 'commission', label: PAY.commission, type: 'money', init: f.commission, max: 8 }, { k: 'commission_until', label: PAY.until, type: 'date', init: f.commission_until },
    { k: 'note', label: PAY.note, init: f.note, max: 500 }, { k: 'tell', label: PAY.tell, type: 'switch' }
  ];
  return { title: PAY.title, save: PAY.save, hint: PAY.hint, before_title: PAY.before, lines: [...t.words, payNow(t), commissionLine(t)].filter(Boolean), set_at: t.set_at, set_by: t.set_by, note: t.note, before: t.before, fields: admin ? fields : null };
};
export const outreachForApp = (o: Outreach) => ({
  ...o, basis_options: [['', 'Choose one'], ...BASIS] as ReadonlyArray<readonly [string, string]>, copy: { ...OUTREACH, sub: OUTREACH.sub(o) },
  rows: o.rows.map((r) => ({ ...r, basis_line: r.basis ? basisLine(r.basis) : null, messages: r.messages.map((m) => ({ ...m, state_word: OUTREACH_STATE[m.state] })) }))
});
