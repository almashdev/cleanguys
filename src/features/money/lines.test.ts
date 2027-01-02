import { describe, expect, it } from 'vitest';
import { cents, lineCents, linesOf, totals } from './lines';

const L = (unit: string, quantity = '1', taxed = true) => ({ label: 'Work', quantity, unit, taxed });
describe('what an invoice comes to', () => {
  it('reads dollars, and a minus as a discount', () => {
    expect(cents('$1,250.5')).toBe(125050); expect(cents('-20')).toBe(-2000); expect(cents('ten')).toBeNull(); expect(cents('1.234')).toBeNull(); expect(cents('')).toBeNull();
  });
  it('rounds a line once, half a cent up', () => { expect(lineCents(L('0.05', '2.5'))).toBe(13); expect(lineCents(L('-0.05', '2.5'))).toBe(-13); expect(lineCents(L('10', '0'))).toBeNull(); expect(lineCents(L('10', '1,5'))).toBe(1500); });
  // by hand: 200.00 + 50.00 = 250.00, 13% of 250.00 = 32.50, and a bin fee of 20.00 without HST: 302.50
  it('takes the HST once, on the lines that carry it', () => expect(totals([L('200'), L('50'), L('20', '1', false)], 1300)).toEqual({ net: 27000, tax: 3250, total: 30250 }));
  // by hand: 3 x 33.33 = 99.99, minus 9.99 = 90.00, HST 11.70
  it('takes a discount off before the HST', () => expect(totals([L('33.33', '3'), L('-9.99')], 1300)).toEqual({ net: 9000, tax: 1170, total: 10170 }));
  it('is nothing with no lines', () => expect(totals([], 1300)).toEqual({ net: 0, tax: 0, total: 0 }));
  it('reads the form in order and drops the empty line', () => {
    const f = new FormData();
    for (const [a, b, c, d] of [['Windows', '2', '100', 'yes'], ['Bin fee', '1', '20', 'no'], ['', '1', '', 'yes']]) { f.append('line_label', a!); f.append('line_quantity', b!); f.append('line_unit', c!); f.append('line_taxed', d!); }
    expect(linesOf(f)).toEqual([{ label: 'Windows', quantity: '2', unit: '100', taxed: true }, { label: 'Bin fee', quantity: '1', unit: '20', taxed: false }]);
  });
});
