import { expect, test } from 'vitest';
import { mayOpen } from './menu';

test('a line of the latest activity links only where the role may go', () => {
  expect(mayOpen('sales', '/admin/sites')).toBe(false);
  expect(mayOpen('admin', '/admin/sites')).toBe(true);
  expect(mayOpen('sales', '/staff/leads/7?tab=notes')).toBe(true);
  expect(mayOpen('sales', '/staff/disputes/7')).toBe(false);
  expect(mayOpen('sales', '/staff/todos')).toBe(true);
  expect(mayOpen('sales', '/admin/customers/7')).toBe(false);
});
