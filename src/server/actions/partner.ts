'use server';
import { headers } from 'next/headers';
import { verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { server, showable } from '@/lib/db';
import { clientIp, rateKey } from '@/server/request';
import { partnerHost } from '@/server/partner';

// A visitor's quote request on a partner site: it goes to that company's portal, never to CleanGuys Sales.
interface State { ok: boolean; message: string }
const str = (f: FormData, k: string, n = 300) => String(f.get(k) ?? '').trim().slice(0, n);
export async function partnerRequest(_: State, f: FormData): Promise<State> {
  if (str(f, 'company_website')) return { ok: true, message: 'Thanks. We got your request.' };
  const host = await partnerHost();
  if (!host) return { ok: false, message: 'This form is not available here.' };
  const h = await headers();
  const human = await verifyTurnstile({ secret: env.turnstileSecret, token: str(f, 'turnstile', 2048), ip: clientIp(h), allowMissingSecret: !env.isProd || env.appEnv !== 'production' });
  if (!human) return { ok: false, message: 'We could not confirm the security check. Reload the page and try again.' };
  try {
    const r = await server<{ number: string }>('wl_request', { host, service: str(f, 'service', 60), name: str(f, 'name', 120), email: str(f, 'email', 200), phone: str(f, 'phone', 40), address: str(f, 'address', 200),
      city: str(f, 'city', 80), postal: str(f, 'postal', 10), preferred_date: str(f, 'preferred_date', 10), notes: str(f, 'notes', 2000), rate_key: await rateKey(h) });
    return { ok: true, message: `Thanks. We got your request ${r.number} and will send your quote by email, usually within one business day.` };
  } catch (e) { return { ok: false, message: showable(e) }; }
}
