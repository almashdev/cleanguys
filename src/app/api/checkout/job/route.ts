import { NextRequest, NextResponse } from 'next/server';
import { server } from '@/lib/db';
import { signInFor } from '@/features/client/sign-in';
import { clientEmail } from '@/server/client';

// The account's old "Pay" link (/api/checkout/job?invoice_id=...): the invoice now has its own private pay page, so
// a signed-in client is sent there. Nothing is charged here.
export async function GET(request: NextRequest) {
  const email = await clientEmail();
  if (!email) return NextResponse.redirect(new URL(signInFor(request.nextUrl.pathname + request.nextUrl.search), request.url));
  const id = request.nextUrl.searchParams.get('invoice_id') ?? '';
  const a = await server<{ invoices: Array<{ id: string; token: string; number: string; status: string }> }>('client_account', { email });
  const all = a.invoices ?? [];
  const match = all.find((i) => i.id === id) ?? all.find((i) => i.status !== 'paid' && i.status !== 'void');
  return NextResponse.redirect(new URL(match ? `/invoice/${match.token}` : '/account/history', request.url));
}
