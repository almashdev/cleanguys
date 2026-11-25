
// The own-domain add-on of a partner site is a monthly subscription (migration 0040). The kit's payments cover
// customers, charges and payouts; a subscription is the one thing it does not, so it is a thin layer here over the same
// Stripe account and key: a hosted Checkout session in subscription mode, a read, and a cancel. Pure (no server-only),
// so tests drive it with a mocked fetch. Money is integer cents; every write carries an idempotency key.
export interface SubscriptionFacts { id: string; status: string; cancelAtPeriodEnd: boolean; periodEnd: string | null; customerId: string | null }
export interface DomainCheckout { customerId: string; domain: string; amountCents: number; fleetId: string; successUrl: string; cancelUrl: string }
export interface Subscriptions {
  readonly mode: 'live' | 'test' | 'fake';
  checkout(r: DomainCheckout): Promise<{ url: string; id: string; instant?: SubscriptionFacts }>;
  retrieve(id: string): Promise<SubscriptionFacts>;
  /** atPeriodEnd: the paid month stays; otherwise it ends now (a failed payment past its grace). */
  cancel(id: string, atPeriodEnd: boolean): Promise<SubscriptionFacts>;
}
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** A Stripe subscription object as the facts the database needs. The period end sits on the item in current API versions. */
export function toFacts(o: Obj): SubscriptionFacts {
  const item = obj(Array.isArray(obj(o.items)?.data) ? (obj(o.items)!.data as unknown[])[0] : null);
  const end = typeof item?.current_period_end === 'number' ? item.current_period_end : typeof o.current_period_end === 'number' ? o.current_period_end : null;
  const cust = str(o.customer) ?? str(obj(o.customer)?.id);
  return { id: String(o.id), status: String(o.status ?? ''), cancelAtPeriodEnd: o.cancel_at_period_end === true || (typeof o.cancel_at === 'number' && o.cancel_at > 0 && o.status === 'active'),
    periodEnd: end ? new Date(end * 1000).toISOString() : null, customerId: cust };
}

/** The database call for a subscription event of ours (metadata purpose partner_domain), or null for any other event. */
export function domainEventCall(e: { type: string; data: { object: Obj } }): Record<string, unknown> | null {
  if (!/^customer\.subscription\.(created|updated|deleted)$/.test(e.type)) return null;
  const o = e.data.object;
  const m = (obj(o.metadata) ?? {}) as Record<string, string>;
  if (m.purpose !== 'partner_domain') return null;
  const f = toFacts(o);
  return { sub_id: f.id, fleet_id: m.fleet_id ?? null, customer: f.customerId, status: f.status, cancel_at_period_end: f.cancelAtPeriodEnd, period_end: f.periodEnd, deleted: e.type.endsWith('.deleted') };
}
/** The same, from facts read back after our own cancel (the webhook repeats it later; the database ignores the repeat). */
export const domainEventFromFacts = (f: SubscriptionFacts, fleetId: string, deleted: boolean): Record<string, unknown> =>
  ({ sub_id: f.id, fleet_id: fleetId, customer: f.customerId, status: f.status, cancel_at_period_end: f.cancelAtPeriodEnd, period_end: f.periodEnd, deleted });

export function fakeSubscriptions(): Subscriptions & { subs: Map<string, SubscriptionFacts> } {
  const subs = new Map<string, SubscriptionFacts>();
  let n = 0;
  return {
    mode: 'fake', subs,
    async checkout(r) {
      const f: SubscriptionFacts = { id: `sub_fake_${++n}`, status: 'active', cancelAtPeriodEnd: false, periodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(), customerId: r.customerId };
      subs.set(f.id, f);
      return { url: r.successUrl, id: `cs_fake_${n}`, instant: { ...f } };
    },
    async retrieve(id) { const f = subs.get(id); if (!f) throw new Error(`No such subscription: '${id}'`); return { ...f }; },
    async cancel(id, atPeriodEnd) {
      const f = subs.get(id); if (!f) throw new Error(`No such subscription: '${id}'`);
      if (atPeriodEnd) f.cancelAtPeriodEnd = true; else f.status = 'canceled';
      return { ...f };
    }
  };
}
