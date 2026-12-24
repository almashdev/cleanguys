import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nextLine, staffTierLine, tierLine } from './rewards';

const member = { tier: 'Member', percent: 0, jobs: 1, paid_cents: 20000, next: { tier: 'Silver', percent: 5, jobs: 1, cents: 55000 } };

describe('client rewards in words', () => {
  it('says the tier, the way to the next one, and nothing at the top', () => {
    expect(tierLine(member)).toBe('Member');
    expect(nextLine(member)).toBe('1 more paid job or $550.00 more to Silver (5% off)');
    expect(nextLine({ ...member, next: { tier: 'Gold', percent: 8, jobs: 3, cents: null } })).toBe('3 more paid jobs to Gold (8% off)');
    expect(nextLine({ ...member, next: null })).toBeNull();
    expect(staffTierLine({ ...member, tier: 'Silver', percent: 5, jobs: 2 })).toBe('Silver: 5% off every quote \u00b7 2 paid jobs, $200.00 in 12 months');
  });
  it('the app says the same words as the site', () => {
    const words = (file: string) => readFileSync(file, 'utf8').split('export const tierLine')[1];
    expect(words('apps/cleanguys-native/src/api/rewards.ts')).toBe(words('src/features/client/rewards.ts'));
  });
});
