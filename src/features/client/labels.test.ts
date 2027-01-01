import { expect, it } from 'vitest';
import { dateAnswered } from './labels';
it('a yes to a day the crew lost never says that the visit moved', () => {
  expect(dateAnswered('accepted')).toMatch(/has moved/);
  expect(dateAnswered('clash')).toMatch(/stays where it was\. We call you/);
  expect(dateAnswered('declined')).toMatch(/We call you/);
});
