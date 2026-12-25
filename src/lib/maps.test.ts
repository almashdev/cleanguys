import { expect, it } from 'vitest';
import { directions } from './maps';

it('routes the stops in order and ends at the last', () => {
  const u = new URL(directions(['1 Test Rd, Ajax', '2 Test Rd, Ajax', '3 Test Rd & Main, Ajax']));
  expect(u.searchParams.get('destination')).toBe('3 Test Rd & Main, Ajax');
  expect(u.searchParams.get('waypoints')).toBe('1 Test Rd, Ajax|2 Test Rd, Ajax');
});
it('one stop has no waypoints, and a long day stays within nine', () => {
  expect(new URL(directions(['1 Test Rd'])).searchParams.has('waypoints')).toBe(false);
  expect(new URL(directions(Array.from({ length: 14 }, (_, i) => `${i} Test Rd`))).searchParams.get('waypoints')!.split('|')).toHaveLength(9);
});
