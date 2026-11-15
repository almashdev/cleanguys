import { formEncode, STRIPE_API_VERSION, stripeKeyMode } from '@almash/kit/payments';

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

export function stripeSubscriptions(secretKey: string, fetcher: typeof fetch = (...a) => fetch(...a)): Subscriptions {
  const mode = stripeKeyMode(secretKey);
  if (!mode) throw new Error('The Stripe secret key is missing or is not a secret key.');
  async function call(method: 'GET' | 'POST', path: string, params: Record<string, string | number | undefined> = {}, idem?: string): Promise<Obj> {
    const body = formEncode(params);
    const res = await fetcher(method === 'GET' && body ? `https://api.stripe.com/v1${path}?${body}` : `https://api.stripe.com/v1${path}`, {
      method, signal: AbortSignal.timeout(30_000), body: method === 'POST' ? body : undefined,
      headers: { authorization: `Bearer ${secretKey}`, 'stripe-version': STRIPE_API_VERSION, ...(method === 'POST' ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...(idem ? { 'idempotency-key': idem } : {}) }
    });
    const json = ((await res.json().catch(() => ({}))) ?? {}) as Obj;
    if (!res.ok) throw new Error(str(obj(json.error)?.message) ?? `Stripe error ${res.status}`);
    return json;
  }
  const id = encodeURIComponent;
  return {
    mode,
    async checkout(r) {
      if (!Number.isInteger(r.amountCents) || r.amountCents <= 0) throw new Error('The monthly price must be a positive whole number of cents.');
      const s = await call('POST', '/checkout/sessions', {
        mode: 'subscription', customer: r.customerId, success_url: r.successUrl, cancel_url: r.cancelUrl, client_reference_id: r.fleetId,
        'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': 'cad', 'line_items[0][price_data][unit_amount]': r.amountCents,
        'line_items[0][price_data][recurring][interval]': 'month', 'line_items[0][price_data][product_data][name]': `Own domain: ${r.domain}`,
        'subscription_data[metadata][purpose]': 'partner_domain', 'subscription_data[metadata][fleet_id]': r.fleetId, 'metadata[purpose]': 'partner_domain', 'metadata[fleet_id]': r.fleetId
      }, `domain-checkout:${r.fleetId}:${r.domain}:${r.amountCents}:${new Date().toISOString().slice(0, 13)}`);
      return { url: String(s.url), id: String(s.id) };
    },
    async retrieve(sub) { return toFacts(await call('GET', `/subscriptions/${id(sub)}`)); },
    async cancel(sub, atPeriodEnd) {
      if (atPeriodEnd) return toFacts(await call('POST', `/subscriptions/${id(sub)}`, { cancel_at_period_end: 'true' }, `domain-cancel-end:${sub}`));
      return toFacts(await callDelete(sub));
    }
  };
  async function callDelete(sub: string): Promise<Obj> {
    const res = await fetcher(`https://api.stripe.com/v1/subscriptions/${id(sub)}`, { method: 'DELETE', signal: AbortSignal.timeout(30_000), headers: { authorization: `Bearer ${secretKey}`, 'stripe-version': STRIPE_API_VERSION } });
    const json = ((await res.json().catch(() => ({}))) ?? {}) as Obj;
    if (!res.ok) throw new Error(str(obj(json.error)?.message) ?? `Stripe error ${res.status}`);
    return json;
  }
}

/** In memory, for tests and local work: nothing leaves the process. Checkout is paid at once. */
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
