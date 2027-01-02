import { expect, it } from 'vitest';
import { hoursInput, takesFor } from './model';

const form = (o: Record<string, string | string[]>) => hoursInput((k) => (typeof o[k] === 'string' ? o[k] as string : ''), (k) => (Array.isArray(o[k]) ? o[k] as string[] : []));
it('sends the days that have hours, also a half one so the database can say which', () => {
  expect(form({ staff_id: 'a', takes: 'lead', from_1: '09:00', to_1: '12:00', from_0: '10:00' }).hours).toEqual({ 1: ['09:00', '12:00'], 0: ['10:00', ''] });
});
it('keeps the days off that stay ticked and adds a range', () => {
  expect(form({ off: ['2027-01-04'], off_from: '2027-01-30', off_to: '2027-02-01' }).off).toEqual(['2027-01-04', '2027-01-30', '2027-01-31', '2027-02-01']);
  expect(form({ off_from: '2027-01-30' }).off).toEqual(['2027-01-30']); expect(form({ off_from: '2027-01-30', off_to: '2027-01-01' }).off).toEqual([]);
});
it('offers each role what it can open', () => { expect([takesFor('sales'), takesFor('dispatch'), takesFor('admin').length]).toEqual([['lead'], ['crew'], 3]); });
