import { NextRequest, NextResponse } from 'next/server';
import { server } from '@/lib/db';
import { clientEmail } from '@/server/client';

const ACTIVE = new Set(['requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress']);
export async function GET(request: NextRequest) {
  const email = await clientEmail();
  if (!email) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const a = await server<{ jobs: Array<{ status: string }> }>('client_account', { email });
  const active = request.nextUrl.searchParams.get('active') === 'true';
  return NextResponse.json(active ? a.jobs.filter((j) => ACTIVE.has(j.status)) : a.jobs);
}
