import { describe, expect, it } from 'vitest';
import { domainEventCall, fakeSubscriptions, toFacts } from './core';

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
  it('the fake takes payment at once and cancels', async () => {
    const s = fakeSubscriptions();
    const r = await s.checkout({ customerId: 'cus', domain: 'x.example.test', amountCents: 1500, fleetId: 'f1', successUrl: 'https://x.example.test/ok', cancelUrl: 'n' });
    expect(r.instant?.status).toBe('active');
    expect((await s.cancel(r.instant!.id, true)).cancelAtPeriodEnd).toBe(true);
    expect((await s.cancel(r.instant!.id, false)).status).toBe('canceled');
  });
});
