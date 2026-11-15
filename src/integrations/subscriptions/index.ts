import 'server-only';
import { payments } from '@/integrations/payments';
import { fakeSubscriptions, stripeSubscriptions, type Subscriptions } from './stripe';

// The subscription provider follows the payments setup (payments()): Stripe with the same key, or the fake one in tests
// and local work. Chosen once per server process (the fake keeps its memory on globalThis, one for every route).
const g = globalThis as unknown as { __cgSubs?: Subscriptions };
export function subscriptions(): Subscriptions {
  const setup = payments();
  g.__cgSubs ??= setup.mode === 'fake' ? fakeSubscriptions() : stripeSubscriptions(process.env.STRIPE_SECRET_KEY ?? '');
  return g.__cgSubs;
}
