import { describe, expect, it } from 'vitest';
import { dollarsToCents, earningRow, earningTotals } from './fleet';

const job = (o: Partial<Parameters<typeof earningRow>[0]> = {}) => ({ quoted_amount_cad: 100, final_amount_cad: null, fleet_payout_cad: null, platform_fee_pct: 7, status: 'completed', scheduled_date: '2026-12-03', ...o });
describe('the fleet earnings rules', () => {
  it('takes the fee from the final amount, else the quote, and prefers the stored payout', () => {
    expect(earningRow(job())).toEqual({ gross: 100, fee: 7, net: 93 });
    expect(earningRow(job({ final_amount_cad: 200, platform_fee_pct: null }))).toEqual({ gross: 200, fee: 14, net: 186 });
    expect(earningRow(job({ fleet_payout_cad: 80 })).net).toBe(80);
  });
  it('totals paid jobs, and those of the month', () => {
    const rows = [job({ status: 'paid', fleet_payout_cad: 80 }), job({ status: 'paid', fleet_payout_cad: 20, scheduled_date: '2026-11-30' }), job({ fleet_payout_cad: 500 })];
    expect(earningTotals(rows, '2026-12')).toEqual({ total: 100, thisMonth: 80 });
  });
  it('rounds cents', () => { expect(dollarsToCents(19.995)).toBe(2000); expect(dollarsToCents(0.1 + 0.2)).toBe(30); });
});
