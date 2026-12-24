// The words and rules of the fleet portal pages (/fleet/**), shared by the site pages and the native app (the app reads
// them through GET /api/m/v1/fleet/copy), so a change is made once. Pure: no server or database import.

/** The status filter on the jobs page: '' is All. */
export const FLEET_JOB_FILTERS = ['', 'assigned', 'scheduled', 'in_progress', 'completed', 'paid'] as const;
/** The next step of a job and the button that takes it. */
export const FLEET_STATUS_FLOW: Record<string, { next: string; label: string }> = {
  scheduled: { next: 'en_route', label: 'I am on my way' },
  assigned: { next: 'en_route', label: 'I am on my way' },
  en_route: { next: 'in_progress', label: 'Start the job' },
  in_progress: { next: 'completed', label: 'The job is done' }
};
export const FLEET_COPY = {
  portal: 'Crew portal',
  signInBlurb: 'Enter the email address on your company account. We send you a link that signs you in.',
  emailLabel: 'Email address',
  emailPlaceholder: 'you@example.com',
  earningsNote: 'Payouts are sent by Interac e-Transfer to the email address on your account, after our Finance team approves each one.',
  payoutsTitle: 'Payouts',
  payoutsNote: 'Payouts are sent by Interac e-Transfer to the email address on this account. There is nothing to set up.',
  planNote: 'To change your plan or your email address, reply to any of our emails.',
  beforeFirst: 'Add a before photo. Then you can start the job.',
  afterFirst: 'Add an after photo. Then you can finish the job.',
  noJobs: 'No jobs here.',
  noJobsToday: 'No job today.',
  noJobsUpcoming: 'No job is booked after today.',
  noEarnings: 'No finished job yet. Your payouts show here after your first one.',
  noMessages: 'No messages yet.',
  messagePlaceholder: 'Write to the office'
} as const;
/** What the crew reads for a job's status, and for the state of its payout. */
export const FLEET_STATUS_WORDS: Record<string, string> = { scheduled: 'Scheduled', assigned: 'Yours', en_route: 'On the way', in_progress: 'In progress', completed: 'Done', invoiced: 'Done', paid: 'Done', cancelled: 'Cancelled' };
export const FLEET_PAYOUT_WORDS: Record<string, string> = { waiting: 'Finance checks it', approved: 'Approved', held: 'On hold', cancelled: 'Cancelled' };
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

export interface EarningJob { quoted_amount_cad: number | null; final_amount_cad: number | null; fleet_payout_cad: number | null; platform_fee_pct: number | null; status: string; scheduled_date: string | null }
/** Gross, platform fee and net payout of one finished job, in dollars (the earnings page rule). */
export function earningRow(j: EarningJob): { gross: number; fee: number; net: number } {
  const gross = num(j.final_amount_cad ?? j.quoted_amount_cad);
  const fee = gross * (j.platform_fee_pct ?? 7) / 100;
  return { gross, fee, net: j.fleet_payout_cad ? num(j.fleet_payout_cad) : gross - fee };
}
/** Total of paid jobs, and of the paid jobs scheduled in `month` (YYYY-MM), in dollars. */
export function earningTotals(jobs: readonly EarningJob[], month: string): { total: number; thisMonth: number } {
  const paid = jobs.filter((j) => j.status === 'paid');
  return {
    total: paid.reduce((s, j) => s + num(j.fleet_payout_cad), 0),
    thisMonth: paid.filter((j) => (j.scheduled_date ?? '').slice(0, 7) === month).reduce((s, j) => s + num(j.fleet_payout_cad), 0)
  };
}
export const dollarsToCents = (d: number): number => Math.round(d * 100);
