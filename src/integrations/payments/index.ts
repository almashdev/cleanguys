import 'server-only';
import { paymentsFromEnv, type PaymentsDb, type PaymentsSetup } from '@almash/kit/payments';
import type { ServerName } from '@/lib/db/types';
import { server } from '@/lib/db';

// Payments through the kit: Stripe in production (a live key and the webhook secret, or nothing is charged and the
// pages say card payments are off), the fake provider for tests and local work. Chosen once per server process; the
// fake provider's memory must be one for every route, so it lives on globalThis.
const g = globalThis as unknown as { __cgPayments?: PaymentsSetup };
export function payments(): PaymentsSetup {
  const e = process.env;
  g.__cgPayments ??= paymentsFromEnv({ PAYMENTS_PROVIDER: e.PAYMENTS_PROVIDER, STRIPE_SECRET_KEY: e.STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET: e.STRIPE_WEBHOOK_SECRET,
    ALMASH_ENV: e.APP_ENV === 'production' ? 'production' : e.APP_ENV ?? 'development', NODE_ENV: e.APP_ENV === 'production' ? 'production' : 'development' });
  return g.__cgPayments;
}
export const paymentsReady = (): boolean => { try { payments(); return true; } catch { return false; } };
/** The kit's flows reach the database through public.server only, by their kit_* names (migration 0034). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => server(`kit_${fn}` as ServerName, args ?? {}) as Promise<T> };
