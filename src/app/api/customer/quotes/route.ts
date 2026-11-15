import { NextRequest, NextResponse } from 'next/server';
import { server, showable } from '@/lib/db';
import { rateKey } from '@/server/request';
import { clientEmail } from '@/server/client';

// The signed-in quote request from the account: the same path as the website form (a lead, the request, a Sales
// To-do and the receipt email), with the client's own details.
export async function POST(request: NextRequest) {
  const email = await clientEmail();
  if (!email) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { service_type?: string; service_address?: { line1?: string; city?: string }; preferred_date?: string | null; notes?: string };
  const me = await server<{ customer: { name: string | null; phone: string | null } | null }>('client_account', { email });
  try {
    const r = await server('submit_quote_request', { service: String(body.service_type ?? '').replace(/_/g, '-'), email, name: me.customer?.name ?? '', phone: me.customer?.phone ?? '',
      address: body.service_address?.line1 ?? '', city: body.service_address?.city ?? '', preferred_date: body.preferred_date ?? '', message: String(body.notes ?? '').slice(0, 2000),
      path: '/account/request', source: 'account', rate_key: (await rateKey()) ?? '' });
    return NextResponse.json(r);
  } catch (e) { return NextResponse.json({ error: showable(e) }, { status: 400 }); }
}
