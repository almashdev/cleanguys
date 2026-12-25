import { planAction, planDay, planLines, planMoney, planNotice, type PlanData, type PlanDo, type PlanWords } from '@almash/kit/plans/model';
import { COPY } from './copy';

// Free and Pro for a partner site (0131), in CleanGuys' words. The site's page and the phone app read the same.
export const PLAN_WORDS: PlanWords = {
  features: { own_domain: 'Your own web address, like yourcompany.ca, with its certificate', no_badge: 'No "Powered by CleanGuys" line on your site', own_email_logo: 'Your logo in the emails your clients get' },
  limits: { services: (n) => (n === null ? 'Every service you offer' : `Up to ${n} services on your site`) },
  free: ['Your booking site on our address, in your name and colours', 'Quotes, bookings and card payments from your own clients']
};
export interface SitePlan { plan: PlanData; before_plans: boolean; old_plan: boolean }

/** What the screens show: Free as this company has it, and no way to start Pro while cards are off. */
export function planShown(d: SitePlan, cardsOn: boolean): PlanData {
  return { ...d.plan, on: d.plan.on && cardsOn,
    plans: d.plan.plans.map((p) => (d.before_plans && p.price_cents === 0 ? { ...p, limits: { ...p.limits, services: null }, features: [...new Set([...p.features, 'no_badge'])] } : p)) };
}
/** The plain line about buying, when there is something to say. */
export function planNote(d: SitePlan, cardsOn: boolean): string | null {
  if (d.old_plan) return COPY.plan.old;
  if (d.plan.subscription) return !cardsOn && d.plan.subscription.status === 'past_due' ? COPY.plan.cardsOff : null;
  return !cardsOn ? COPY.plan.cardsOff : d.plan.on ? null : COPY.plan.offSale;
}

const LABEL: Record<PlanDo, (name: string) => string> = { choose: (n) => `Upgrade to ${n}`, pay: () => 'Pay with another card', cancel: (n) => `Go back to ${n}`, resume: (n) => `Keep ${n}` };
/** The same card for the phone app, ready to draw. */
export function planForApp(d: SitePlan, cardsOn: boolean) {
  const v = planShown(d, cardsOn), s = v.subscription;
  return {
    title: COPY.plan.title, notice: planNotice(v)?.text ?? null, note: planNote(d, cardsOn), before: d.before_plans && v.current === 'free' ? COPY.plan.before : null,
    plans: d.old_plan ? [] : v.plans.map((p) => {
      const act = planAction(v, p);
      return { key: p.key, name: p.name, blurb: p.blurb, price: p.price_cents > 0 ? `${planMoney(s?.plan === p.key && s.source === 'card' ? s.price_cents : p.price_cents)} a ${p.period}` : 'Always free', current: p.key === v.current,
        lines: planLines(p, v.plans, PLAN_WORDS), act: !cardsOn && act === 'pay' ? null : act, label: act ? LABEL[act](p.name) : null,
        ask: act === 'cancel' ? (s!.status === 'past_due' ? 'Stop Pro now? Nothing more is charged.' : `Stop Pro? It stays on until ${planDay(s!.period_end)}, then your site goes back to its free address.`) : null };
    }),
    receipts: v.receipts.map((r) => ({ number: r.number, line: `${planDay(r.paid_at)} · ${planMoney(r.amount_cents)} · ${r.number}` }))
  };
}
