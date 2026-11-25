import 'server-only';
import { payments } from '@/integrations/payments';
import { fakeSubscriptions, type Subscriptions } from './core';

// Monthly card payments (the own-domain add-on). Owner rule 2026-11-24: nothing runs on Stripe, so outside tests and
// local work there is no subscription provider: subscriptions() is null and the add-on is invoiced by the team instead.
// The fake keeps its memory on globalThis, one for every route.
const g = globalThis as unknown as { __cgSubs?: Subscriptions };
export function subscriptions(): Subscriptions | null {
  if (payments().mode !== 'fake') return null;
  g.__cgSubs ??= fakeSubscriptions();
  return g.__cgSubs;
}
