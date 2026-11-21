import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIpFrom } from '@/lib/identity';

/** The visitor's address as our front door reports it (CF-Connecting-IP, then X-Real-IP, nothing else). */
export function clientIp(h: Headers): string | null {
  return clientIpFrom((n) => h.get(n));
}
/** A salted, day-scoped key for rate limits. The address itself never reaches the database or the logs. */
export async function rateKey(h?: Headers): Promise<string | null> {
  return addressKey(clientIp(h ?? (await headers())), env.rateSalt);
}
