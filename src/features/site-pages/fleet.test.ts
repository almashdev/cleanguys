import { describe, expect, it } from 'vitest';
import { dollarsToCents, earningTotals, type EarningJob } from './fleet';

const job = (o: Partial<EarningJob> = {}): EarningJob => ({ fleet_payout_cad: null, status: 'completed', scheduled_date: '2026-12-03', ...o });
describe('the fleet earnings rules', () => {
  it('totals paid jobs, and those of the month', () => {
    const rows = [job({ status: 'paid', fleet_payout_cad: 80 }), job({ status: 'paid', fleet_payout_cad: 20, scheduled_date: '2026-11-30' }), job({ fleet_payout_cad: 500 })];
    expect(earningTotals(rows, '2026-12')).toEqual({ total: 100, thisMonth: 80 });
  });
  it('rounds cents', () => { expect(dollarsToCents(19.995)).toBe(2000); expect(dollarsToCents(0.1 + 0.2)).toBe(30); });
});
