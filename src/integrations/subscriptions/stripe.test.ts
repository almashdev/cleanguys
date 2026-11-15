import { describe, expect, it } from 'vitest';
import { domainEventCall, fakeSubscriptions, stripeSubscriptions, toFacts } from './stripe';

const sub = (o: Record<string, unknown>) => ({ id: 'sub_1', status: 'active', customer: 'cus_1', cancel_at_period_end: false, metadata: { purpose: 'partner_domain', fleet_id: 'f1' }, items: { data: [{ current_period_end: 1800000000 }] }, ...o });
describe('own domain subscription', () => {
  it('reads the period end from the item, or from the subscription in older versions', () => {
    expect(toFacts(sub({})).periodEnd).toBe('2027-01-15T08:00:00.000Z');
    expect(toFacts(sub({ items: undefined, current_period_end: 1800000000 })).periodEnd).toBe('2027-01-15T08:00:00.000Z');
  });
  it('turns our subscription events into the database call, and leaves every other event alone', () => {
    expect(domainEventCall({ type: 'customer.subscription.updated', data: { object: sub({ status: 'past_due' }) } })).toMatchObject({ sub_id: 'sub_1', fleet_id: 'f1', status: 'past_due', deleted: false });
    expect(domainEventCall({ type: 'customer.subscription.deleted', data: { object: sub({ status: 'canceled' }) } })).toMatchObject({ deleted: true });
    expect(domainEventCall({ type: 'customer.subscription.updated', data: { object: sub({ metadata: {} }) } })).toBeNull();
    expect(domainEventCall({ type: 'invoice.paid', data: { object: sub({}) } })).toBeNull();
  });
  it('starts a monthly Checkout for the domain, with our metadata, and refuses a bad amount', async () => {
    const seen: Array<{ url: string; body: string; key: string | null }> = [];
    const f = (async (url: string, init: RequestInit) => { seen.push({ url, body: String(init.body), key: new Headers(init.headers).get('idempotency-key') }); return new Response(JSON.stringify({ id: 'cs_1', url: 'https://pay.example.test/cs_1' }), { status: 200 }); }) as unknown as typeof fetch;
    const s = stripeSubscriptions('sk_test_abcdefgh', f);
    const r = await s.checkout({ customerId: 'cus_1', domain: 'bee-co.example.test', amountCents: 1500, fleetId: 'f1', successUrl: 'https://bee.example.test/ok', cancelUrl: 'https://bee.example.test/no' });
    expect(r.url).toBe('https://pay.example.test/cs_1');
    const b = new URLSearchParams(seen[0]!.body);
    expect(seen[0]!.url).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect([b.get('mode'), b.get('line_items[0][price_data][unit_amount]'), b.get('line_items[0][price_data][recurring][interval]'), b.get('subscription_data[metadata][purpose]'), b.get('subscription_data[metadata][fleet_id]')]).toEqual(['subscription', '1500', 'month', 'partner_domain', 'f1']);
    expect(seen[0]!.key).toMatch(/^domain-checkout:f1:/);
    await expect(s.checkout({ customerId: 'c', domain: 'x.example.test', amountCents: 0, fleetId: 'f1', successUrl: 'a', cancelUrl: 'b' })).rejects.toThrow('positive whole number');
  });
  it('cancels at the period end, or now', async () => {
    const calls: Array<{ method: string; url: string }> = [];
    const f = (async (url: string, init: RequestInit) => { calls.push({ method: String(init.method), url }); return new Response(JSON.stringify(sub({ cancel_at_period_end: init.method === 'POST' })), { status: 200 }); }) as unknown as typeof fetch;
    const s = stripeSubscriptions('sk_test_abcdefgh', f);
    expect((await s.cancel('sub_1', true)).cancelAtPeriodEnd).toBe(true);
    await s.cancel('sub_1', false);
    expect(calls.map((c) => c.method)).toEqual(['POST', 'DELETE']);
  });
  it('refuses a key that is not a Stripe secret key', () => { expect(() => stripeSubscriptions('nope')).toThrow(); });
  it('the fake takes payment at once and cancels like Stripe', async () => {
    const s = fakeSubscriptions();
    const r = await s.checkout({ customerId: 'cus', domain: 'x.example.test', amountCents: 1500, fleetId: 'f1', successUrl: 'https://x.example.test/ok', cancelUrl: 'n' });
    expect(r.instant?.status).toBe('active');
    expect((await s.cancel(r.instant!.id, true)).cancelAtPeriodEnd).toBe(true);
    expect((await s.cancel(r.instant!.id, false)).status).toBe('canceled');
  });
});
