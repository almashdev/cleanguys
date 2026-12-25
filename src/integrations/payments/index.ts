import 'server-only';
import { airwallexAdapter, airwallexApi, airwallexPayoutsApi, cardRefusedAlert, cardSetupFromEnv, runAirwallexPayouts, type AirwallexAdapter, type AirwallexPayoutsApi, type CardSetup, type PaymentsDb } from '@almash/kit/payments';
import { decryptField, fieldKeysFromEnv } from '@almash/kit/security';
import type { ServerName } from '@/lib/db/types';
import { server } from '@/lib/db';

/** A payment that cannot open, or a card form that did not open for the client (/pay): an alert, a To do and the Admins' email, all
 *  from the one database call (0101). */
export const cardRefused = cardRefusedAlert(() => payDb, { url: () => '/staff/payments' });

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
  (c) => airwallexAdapter(airwallexApi(c), { env: c.env, descriptor: 'CLEANGUYS', brand: 'CleanGuys', customerPrefix: 'CG',
    onRefused: cardRefused }));
  return g.__cgPayments;
}
/** Cards can be taken now (a real or test processor, not off). */
export const paymentsReady = (): boolean => { try { return payments().provider !== 'off'; } catch { return false; } };
/** The Airwallex adapter, only when Airwallex is the card processor (its confirm and webhook routes). */
export const airwallexOnly = (): AirwallexAdapter | null => { try { const p = payments(); return p.provider === 'airwallex' ? (p.adapter as AirwallexAdapter) : null; } catch { return null; } };
/** The kit's flows reach the database through public.server only, by their kit_* names (migration 0034). */
export const payDb: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => server(`kit_${fn}` as ServerName, args ?? {}) as Promise<T> };

/** Subcontractor payouts through Airwallex (REQ-088, kit sql/airwallex-payout.sql.tmpl, migration 0074), only with the Airwallex
 *  keys. A payout goes only once Finance or an Admin approved it for the company's verified bank account; every other payout
 *  stays on the manual e-Transfer To do (0058). */
const gp = globalThis as unknown as { __cgPayouts?: AirwallexPayoutsApi | null };
function payoutsApi(): AirwallexPayoutsApi | null {
  if (gp.__cgPayouts === undefined) {
    const e = process.env;
    gp.__cgPayouts = e.AIRWALLEX_CLIENT_ID && e.AIRWALLEX_API_KEY ? airwallexPayoutsApi({ clientId: e.AIRWALLEX_CLIENT_ID, apiKey: e.AIRWALLEX_API_KEY, env: e.AIRWALLEX_ENV === 'demo' ? 'demo' : 'prod' }) : null;
  }
  return gp.__cgPayouts;
}
export async function sendAirwallexPayouts(): Promise<void> {
  const api = payoutsApi();
  // no key: nothing can be sent, so the switch goes off and approved payouts get their hand To do
  if (!api) { await payDb.rpc('payout_awx_no_key'); return; }
  await runAirwallexPayouts(api, payDb, { decrypt: (stored) => decryptField(stored, fieldKeysFromEnv(process.env)) });
}
