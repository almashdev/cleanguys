// The words and rules of the fleet portal pages (/fleet/**), shared by the site pages and the native app (the app reads
// them through GET /api/m/v1/fleet/copy), so a change is made once. Pure: no server or database import.

export const FLEET_SERVICES = ['window_cleaning', 'pressure_washing', 'gutter_cleaning', 'snow_removal', 'other'] as const;
export const FLEET_AREAS = ['Toronto', 'Mississauga', 'Brampton', 'Vaughan', 'Markham', 'Richmond Hill', 'Oakville', 'Etobicoke', 'Scarborough', 'North York'] as const;
/** The status filter on the jobs page: '' is All. */
export const FLEET_JOB_FILTERS = ['', 'assigned', 'scheduled', 'in_progress', 'completed', 'paid'] as const;
/** The next step of a job and the button that takes it. */
export const FLEET_STATUS_FLOW: Record<string, { next: string; label: string }> = {
  assigned: { next: 'en_route', label: 'Mark En Route' },
  en_route: { next: 'in_progress', label: 'Mark Started' },
  in_progress: { next: 'completed', label: 'Mark Completed' }
};
export const FLEET_COPY = {
  portal: 'Fleet Portal',
  signInBlurb: 'Sign in with your email to continue',
  emailLabel: 'Email',
  emailPlaceholder: 'you@yourfleet.com',
  earningsNote: 'Earnings are sent by Interac e-Transfer to the email on your account.',
  payoutsTitle: 'Payouts',
  payoutsNote: 'Your earnings are sent by Interac e-Transfer to the email on this account. Nothing to set up.',
  planNote: 'Plan changes are made by the CleanGuys team: reply to any of our emails to change your plan.',
  beforeFirst: 'Upload a before photo before marking started.',
  afterFirst: 'Upload an after photo before marking completed.',
  noJobs: 'No jobs found',
  noJobsToday: 'No jobs today',
  noJobsUpcoming: 'No upcoming jobs',
  noEarnings: 'No completed jobs yet',
  noMessages: 'No messages',
  messagePlaceholder: 'Message admin...'
} as const;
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
