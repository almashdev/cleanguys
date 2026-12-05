import { airwallexConfirm } from '@almash/kit/payments';
import { airwallexOnly } from '@/integrations/payments';
import { rateHit, rateKey } from '@/server/request';

// What the Airwallex payment form reported in the browser (features/pay/AirwallexCard.tsx), for the payment of its pay
// link. The kit reads the payment again from Airwallex before it is held or paid; the card form then settles the pay
// link. Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly();
  if (!a) return Response.json({ ok: false, error: 'Airwallex is not the card processor' }, { status: 409 });
  // the front door's address only, salted, on the shared limiter (security audit 11)
  if (!(await rateHit('airwallex-confirm', await rateKey(), 60, '1 hour').catch(() => true))) return Response.json({ ok: false, error: 'Too many tries. Wait a while.' }, { status: 429 });
  const r = await airwallexConfirm(a, await req.text());
  return Response.json(r.body, { status: r.status });
}
