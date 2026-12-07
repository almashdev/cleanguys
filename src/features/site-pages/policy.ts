// The cancellation policy page's words, built from the numbers the database applies when a job is cancelled or moved
// (migrations 0032, 0033, 0044). The website page and the native app both call cancelItems, so they never disagree.
export interface Policy { free_hours: number; late_hours: number; mid_pct: number; late_pct: number; reschedule_max: number; reschedule_min_hours: number; deposit_pct: number; deposit_min_cents: number }
export const POLICY_FALLBACK: Policy = { free_hours: 48, late_hours: 24, mid_pct: 25, late_pct: 50, reschedule_max: 2, reschedule_min_hours: 24, deposit_pct: 25, deposit_min_cents: 50000 };
export const CANCEL = { title: 'Cancellation policy', intro: 'How to move or cancel a job, and what happens to your deposit.' } as const;
export function cancelItems(p: Policy): Array<[string, string]> {
  return [
    ['Moving the date', `Move a job from your account. The price stays the same. You can move a job online ${p.reschedule_max} times, and not inside ${p.reschedule_min_hours} hours of the visit. After that, contact us.`],
    [`Cancelling ${p.free_hours} hours or more before`, 'No fee. If you paid a deposit, it comes back in full.'],
    [`Cancelling between ${p.late_hours} and ${p.free_hours} hours before`, `A fee of ${p.mid_pct} percent of the job total applies. It is taken from your deposit and is never more than the deposit.`],
    [`Cancelling less than ${p.late_hours} hours before`, `A fee of ${p.late_pct} percent of the job total applies. It is taken from your deposit and is never more than the deposit.`],
    ['The deposit', `Larger jobs need a deposit of ${p.deposit_pct} percent of the total, paid when you book and counted toward the total. It applies to jobs of $${Math.round(p.deposit_min_cents / 100)} or more.`]
  ];
}
