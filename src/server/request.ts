import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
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
