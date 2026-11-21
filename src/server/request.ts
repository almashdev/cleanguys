import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { clientIpFrom, rateAddress } from '@/lib/identity';

/** The visitor's address as our front door reports it (CF-Connecting-IP, then X-Real-IP, nothing else). */
export function clientIp(h: Headers): string | null {
  return clientIpFrom((n) => h.get(n));
}
/**
 * A salted, day-scoped key for rate limits. The address itself never reaches the database or the logs. A request with
 * no address the front door vouches for shares one bucket on the live site, so a limit never fails open there (the
 * database skips the limit when no key is given; a local or CI run has no front door and keeps no limit).
 */
export async function rateKey(h?: Headers): Promise<string | null> {
  return addressKey(rateAddress(clientIp(h ?? (await headers())), env.appEnv === 'production'), env.rateSalt);
}

/** A salted, day-scoped key for something other than an address (a signed-in email, a session's hash). */
export const rateKeyOf = (who: string | null): Promise<string | null> => addressKey(who, env.rateSalt);
/**
 * One hit on the shared database limiter (app.rate_check, the same table every form uses), so a limit holds across
 * containers and restarts. True when the hit is within the limit. A missing key keeps no limit (local and CI only:
 * rateKey always gives one on the live site).
 */
export async function rateHit(scope: string, key: string | null, max: number, window: '1 minute' | '1 hour'): Promise<boolean> {
  if (!key) return true;
  const r = await server<{ ok: boolean }>('rate_check', { key: `${scope}:${key}`, limit: max, window });
  return r.ok;
}
