import { beforeEach, describe, expect, it, vi } from 'vitest';

// REQ-1309: a card form that does not open in the client's browser is told to staff, once a payment, while its pay link is open.
const m = vi.hoisted(() => ({ ok: true, status: 'open', calls: [] as [string, Record<string, unknown>][] }));
vi.mock('@/lib/db', () => ({
  Refusal: class extends Error {}, showable: () => '',
  server: async (name: string, args: Record<string, unknown>) => {
    m.calls.push([name, args]);
    if (name === 'rate_check') return { ok: m.ok };
    if (name === 'kit_payreq_facts') return { id: 'p1', kind: 'pay', status: m.status, reference: 'CG-1001', reason: 'Invoice', amount_cents: 11300, currency: 'cad', intent_id: 'int_1' };
    return { alerted: false };
  }
}));
vi.mock('@/server/request', () => ({ rateKey: async () => 'k', clientIp: () => null }));
vi.mock('@/server/client', () => ({ clientEmail: async () => null }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
const { cardFormTrouble } = await import('@/server/actions/client');
const LINK = 'b'.repeat(43);
const told = () => m.calls.filter(([n]) => n === 'kit_card_payment_refused').map(([, a]) => a.p as Record<string, unknown>);

describe('a card form that did not open', () => {
  beforeEach(() => { m.ok = true; m.status = 'open'; m.calls.length = 0; vi.spyOn(console, 'error').mockImplementation(() => undefined); });
  it('is one alert under the payment, on the staff payments page', async () => {
    await cardFormTrouble(LINK, 'empty');
    expect(told()).toMatchObject([{ key: 'CG-1001', reference: 'CG-1001', url: '/staff/payments', reason: expect.stringContaining('empty') }]);
  });
  it('tells nobody when it is paid, when the word is not ours or after too many tries', async () => {
    m.status = 'paid'; await cardFormTrouble(LINK, 'empty');
    m.status = 'open'; await cardFormTrouble(LINK, 'call this number');
    m.ok = false; await cardFormTrouble(LINK, 'empty');
    expect(told()).toEqual([]);
  });
});
