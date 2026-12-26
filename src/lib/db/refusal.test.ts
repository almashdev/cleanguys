import { expect, it } from 'vitest';
import { writtenForPeople } from './index';

it('a refusal our own functions wrote is shown, and the same code from Postgres itself stays hidden', () => {
  expect(writtenForPeople({ code: '23505', routine: 'exec_stmt_raise' })).toBe(true); // That email already belongs to an investor.
  expect(writtenForPeople({ code: '22023', routine: 'exec_stmt_raise' })).toBe(true); // Tick the box to agree to sign electronically.
  expect(writtenForPeople({ code: 'P0001' })).toBe(true);
  expect(writtenForPeople({ code: '23505', routine: '_bt_check_unique' })).toBe(false);
  expect(writtenForPeople({ code: '22023', routine: 'json_populate_type' })).toBe(false);
});
