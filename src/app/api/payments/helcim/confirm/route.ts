import { headers } from 'next/headers';
import { helcimConfirm } from '@almash/kit/payments';
import { helcimOnly } from '@/integrations/payments';
import { server } from '@/lib/db';

// What the HelcimPay.js card window reported in the browser (features/pay/StripeCard.tsx), for the payment of its
// checkout session. The kit checks the answer's hash with the session's secret (kept on this server) and reads the
// transaction again from Helcim before the payment is held or paid; the card form then settles the pay link as with
// Stripe. Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly();
  if (!h) return Response.json({ ok: false, error: 'Helcim is not the card processor' }, { status: 409 });
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const r0 = await server<{ ok: boolean }>('rate_check', { key: `helcim-confirm:${ip}`, limit: 60, window: '1 hour' }).catch(() => ({ ok: true }));
  if (!r0.ok) return Response.json({ ok: false, error: 'Too many tries. Wait a while.' }, { status: 429 });
  const r = await helcimConfirm(h, await req.text());
  return Response.json(r.body, { status: r.status });
}
