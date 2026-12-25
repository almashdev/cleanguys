import { describe, expect, it } from 'vitest';
import type { PlanData } from '@almash/kit/plans/model';
import { COPY } from './copy';
import { planForApp, planNote, planShown, type SitePlan } from './plan';

const free = { key: 'free', family: 'site', name: 'Free', blurb: 'b', price_cents: 0, period: 'month' as const, active: true, features: [], limits: { services: 5 } };
const pro = { ...free, key: 'pro', name: 'Pro', price_cents: 1500, features: ['own_domain', 'no_badge', 'own_email_logo'], limits: { services: null } };
const of = (o: Partial<SitePlan> = {}, plan: Partial<PlanData> = {}): SitePlan => ({ before_plans: false, old_plan: false, ...o, plan: { on: true, currency: 'cad', grace_days: 7, plans: [free, pro], current: 'free', subscription: null, card: null, receipts: [], ...plan } });
const paid = { plan: 'pro', status: 'active' as const, source: 'card' as const, price_cents: 1200, period: 'month' as const, period_end: '2027-01-24T17:00:00Z', cancel_at_period_end: false, grace_until: null, paying: false, live: true };

describe('Free and Pro on My site', () => {
  it('offers Pro with its price, and what Free leaves out', () => {
    const c = planForApp(of(), true);
    expect(c.plans.map((p) => [p.name, p.price, p.act])).toEqual([['Free', 'Always free', null], ['Pro', '$15 a month', 'choose']]);
    expect(c.plans[0]!.lines.filter((l) => !l.has)).toHaveLength(3);
    expect(c.note).toBeNull();
  });
  it('while cards are off nothing can be bought or paid, and it says so', () => {
    const c = planForApp(of(), false);
    expect(c.plans.every((p) => p.act === null)).toBe(true);
    expect(c.note).toBe(COPY.plan.cardsOff);
    const late = of({}, { current: 'pro', subscription: { ...paid, status: 'past_due', grace_until: '2027-01-31T17:00:00Z' } });
    expect(planForApp(late, false).plans.every((p) => p.act !== 'pay')).toBe(true);
    expect(planNote(late, false)).toBe(COPY.plan.cardsOff);
    // stopping needs no card
    expect(planForApp(of({}, { current: 'pro', subscription: paid }), false).plans[0]!.act).toBe('cancel');
  });
  it('a site from before keeps every service and has no badge on Free', () => {
    const f = planShown(of({ before_plans: true }), true).plans[0]!;
    expect(f.limits.services).toBeNull(); expect(f.features).toContain('no_badge');
    expect(planForApp(of({ before_plans: true }), true).before).toBe(COPY.plan.before);
  });
  it('an open plan shows the price it was bought at', () => expect(planForApp(of({}, { current: 'pro', subscription: paid }), true).plans[1]!.price).toBe('$12 a month'));
  it('the older monthly domain has no plans to press', () => expect(planForApp(of({ old_plan: true }), true).plans).toEqual([]));
});
