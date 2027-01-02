import { expect, it } from 'vitest';
import { heatLine } from './heat';

it('a lead says how hot it is and why; a closed one says nothing', () => {
  expect(heatLine({ score: 65, level: 'hot', why: ['just came in', 'asked for a price'] })).toBe('Hot: just came in, asked for a price');
  expect(heatLine({ score: 10, level: 'cool', why: ['left a phone number'] })).toBe('Can wait: left a phone number');
  expect(heatLine({ score: 0, level: 'cool', why: [] })).toBeNull();
});
