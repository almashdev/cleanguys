import 'server-only';
import { airwallexAdapter, airwallexApi, cardSetupFromEnv, type AirwallexAdapter, type CardSetup, type PaymentsDb } from '@almash/kit/payments';
import type { ServerName } from '@/lib/db/types';
import { server } from '@/lib/db';

// Payments through the kit's card processor seam (REQ-064: one joint Almash Airwallex account, nothing on Stripe or Helcim):
// PAYMENTS_PROVIDER is airwallex, off or fake, and production defaults to airwallex. Airwallex is on only with AIRWALLEX_CLIENT_ID and
// AIRWALLEX_API_KEY (the webhook needs AIRWALLEX_WEBHOOK_SECRET); with one missing cards are off and the pay page shows Interac e-Transfer instead. The fake provider
// is for tests and local work and is off in production. Chosen once per server process; the fake provider's memory must
// be one for every route, so it lives on globalThis.
const g = globalThis as unknown as { __cgPayments?: CardSetup };
export function payments(): CardSetup {
  const e = process.env;
  g.__cgPayments ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: e.PAYMENTS_PROVIDER,
    AIRWALLEX_CLIENT_ID: e.AIRWALLEX_CLIENT_ID, AIRWALLEX_API_KEY: e.AIRWALLEX_API_KEY, AIRWALLEX_WEBHOOK_SECRET: e.AIRWALLEX_WEBHOOK_SECRET, AIRWALLEX_ENV: e.AIRWALLEX_ENV,
    ALMASH_ENV: e.APP_ENV === 'production' ? 'production' : e.APP_ENV ?? 'development', NODE_ENV: e.APP_ENV === 'production' ? 'production' : 'development' },
  undefined, undefined, (c) => airwallexAdapter(airwallexApi(c), { env: c.env, descriptor: 'CLEANGUYS', brand: 'CleanGuys', customerPrefix: 'CG' }));
  return g.__cgPayments;
}
/** Cards can be taken now (a real or test processor, not off). */
export const paymentsReady = (): boolean => { try { return payments().provider !== 'off'; } catch { return false; } };
/** The Airwallex adapter, only when Airwallex is the card processor (its confirm and webhook routes). */
export const airwallexOnly = (): AirwallexAdapter | null => { try { const p = payments(); return p.provider === 'airwallex' ? (p.adapter as AirwallexAdapter) : null; } catch { return null; } };
/** The kit's flows reach the database through public.server only, by their kit_* names (migration 0034). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => server(`kit_${fn}` as ServerName, args ?? {}) as Promise<T> };
