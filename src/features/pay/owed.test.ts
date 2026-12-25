import { describe, expect, it } from 'vitest';
import { owedTotal } from '@almash/kit/payments/owed';
import { owedOf, type OwedData } from './owed';

const row: OwedData = { key: 'invoice:CG-I-1', kind: 'invoice', title: 'Gutter cleaning', note: 'Invoice CG-I-1', cents: 5000, due_on: '2030-01-02', overdue: false, token: 'abc', job_id: 'j', say: 'CG-J-1', origin: null, told: false, checking: false };
const on = { cardsOff: false, email: 'pay@example.test', money: (c: number) => `$${(c / 100).toFixed(2)}` };

describe('what a client owes', () => {
  it('opens the page that pays, on the partner\'s own site for a partner\'s client', () => {
    expect(owedOf([row], on)[0]).toMatchObject({ href: '/invoice/abc', how: null, dueOn: '2030-01-02' });
    expect(owedOf([{ ...row, kind: 'quote', origin: 'https://acme.example.test' }], on)[0]!.href).toBe('https://acme.example.test/q/abc');
  });
  it('says how to pay when cards are off, with the reference', () => {
    expect(owedOf([row], { ...on, cardsOff: true })[0]!.how).toBe('Send $50.00 by Interac e-Transfer to pay@example.test with the message CG-J-1.');
  });
  it('money on its way is said and not asked for again', () => {
    expect(owedOf([{ ...row, told: true }], on)[0]!.how).toContain('You told us');
    expect(owedOf([{ ...row, checking: true }], on)[0]!.how).toContain('do not pay again');
  });
  it('shows a total from two rows', () => {
    expect(owedTotal(owedOf([row], on))).toBeNull();
    expect(owedTotal(owedOf([row, { ...row, key: 'c', cents: 250 }], on))).toEqual({ cents: 5250, currency: 'cad' });
  });
});
