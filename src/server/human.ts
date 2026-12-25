import 'server-only';
import { fromOwnPage, verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIp } from './request';

/** The one bot check of every public form: Cloudflare Turnstile, or until its key is set only a form sent from our own page.
 *  The honeypot field and the rate limits hold either way. */
export async function isHuman(token: string, h: Headers): Promise<boolean> {
  if (!env.turnstileSecret) return fromOwnPage(h);
  return verifyTurnstile({ secret: env.turnstileSecret, token, ip: clientIp(h) });
}
