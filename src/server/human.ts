import 'server-only';
import { verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { clientIp } from './request';

/** True when the browser says the form was sent from a page of the address it was sent to. A script that names no page is refused. */
export function fromOwnPage(h: Headers): boolean {
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').toLowerCase();
  let from: string; try { from = new URL(h.get('origin') ?? '').host.toLowerCase(); } catch { return false; }
  const site = h.get('sec-fetch-site');
  return host !== '' && from === host && (site === null || site === 'same-origin');
}

/** The one bot check of every public form: Cloudflare Turnstile, or until its key is set only a form sent from our own page.
 *  The honeypot field and the rate limits hold either way. */
export async function isHuman(token: string, h: Headers): Promise<boolean> {
  if (!env.turnstileSecret) return fromOwnPage(h);
  return verifyTurnstile({ secret: env.turnstileSecret, token, ip: clientIp(h) });
}
