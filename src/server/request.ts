import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';

/** The visitor's address as the proxy reports it (Cloudflare, then Caddy). Used only to make a salted daily key. */
export function clientIp(h: Headers): string | null {
  return h.get('cf-connecting-ip') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
}
/** A salted, day-scoped key for rate limits. The address itself never reaches the database or the logs. */
export async function rateKey(h?: Headers): Promise<string | null> {
  return addressKey(clientIp(h ?? (await headers())), env.rateSalt);
}
