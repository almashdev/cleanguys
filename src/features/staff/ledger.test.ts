import { expect, it } from 'vitest';
import { ledgerTables } from './ledger';
import { hhmm, slot } from '@/lib/clock';

it('says 0.00 for an account with nothing on it, so no amount looks lost', () => {
  const rows = [{ code: '1000', name: 'Card processor balance', debit_cents: 0, credit_cents: 0 }, { code: '2000', name: 'Payable', debit_cents: 0, credit_cents: 500 }];
  expect(ledgerTables({ view: 'tb', rows }, true)[0]!.rows.slice(0, 2)).toEqual([['1000', 'Card processor balance', '0.00', ''], ['2000', 'Payable', '', '5.00']]);
});
it('writes a time of day one way', () => {
  expect([hhmm('09:00:00'), hhmm('12:30'), hhmm('00:05'), hhmm('24:00'), hhmm(null)]).toEqual(['9:00 a.m.', '12:30 p.m.', '12:05 a.m.', '12:00 a.m.', '']);
  expect([slot('09:00', '13:30'), slot('09:00', null), slot(null)]).toEqual(['9:00 a.m. to 1:30 p.m.', '9:00 a.m.', '']);
});
