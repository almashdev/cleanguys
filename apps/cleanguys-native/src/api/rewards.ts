import { money as dollars } from '../api';

// Client rewards in words, the same as the site's src/features/client/rewards.ts. The numbers come from the database.
export interface RewardStatus { tier: string; percent: number; jobs: number; paid_cents: number; next: { tier: string; percent: number; jobs: number | null; cents: number | null } | null }
export interface ClientRewards extends RewardStatus { birthday_percent: number; codes: Array<{ code: string; label: string; ends_on: string }> }

export const tierLine = (r: RewardStatus): string => (r.percent ? `${r.tier}: ${r.percent}% off every quote` : r.tier);
/** What is left to the next tier: jobs, money, or either one. Null at the top. */
export function nextLine(r: RewardStatus): string | null {
  if (!r.next) return null;
  const ways = [r.next.jobs ? `${r.next.jobs} more paid job${r.next.jobs === 1 ? '' : 's'}` : null, r.next.cents ? `${dollars(r.next.cents)} more` : null].filter(Boolean);
  return ways.length ? `${ways.join(' or ')} to ${r.next.tier} (${r.next.percent}% off)` : null;
}
/** The staff line: the tier and what it stands on. */
export const staffTierLine = (r: RewardStatus): string => `${tierLine(r)} · ${r.jobs} paid job${r.jobs === 1 ? '' : 's'}, ${dollars(r.paid_cents)} in 12 months`;
