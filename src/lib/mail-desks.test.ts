import { describe, expect, it } from 'vitest';
import { ourAddress } from '@almash/kit/mail-in';
import { mailDesks } from './mail-desks';

const mail = (to: string) => ({ headers: { to } }) as unknown as Parameters<typeof ourAddress>[0];
describe('the addresses the mail door reads', () => {
  it('reads the address clients pay to, so the bank email about their e-Transfer gets in', () => {
    const ours = mailDesks(' Pay@Shop.example ');
    expect(ourAddress(mail('Pay <pay@shop.example>'), ours)).toBe('pay@shop.example');
    expect(ourAddress(mail('hello@cleanguys.ca'), ours)).toBe('hello@cleanguys.ca');
    expect(ourAddress(mail('someone@shop.example'), ours)).toBeNull();
  });
  it('keeps the desks alone when the setting is empty or is one of them', () => {
    for (const x of ['', null, undefined, 'billing@cleanguys.ca']) expect(mailDesks(x)).toHaveLength(4);
  });
});
