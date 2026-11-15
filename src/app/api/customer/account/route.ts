import { NextRequest, NextResponse } from 'next/server';
import { server, showable } from '@/lib/db';
import { clientEmail } from '@/server/client';

// The client's own details, saved through the server with the signed-in email (the database checks the rest).
export async function PATCH(request: NextRequest) {
  const email = await clientEmail();
  if (!email) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as Record<string, string>;
  try { return NextResponse.json(await server('client_profile_save', { email, name: b.name ?? '', phone: b.phone ?? '', address: b.address ?? '', city: b.city ?? '' })); }
  catch (e) { return NextResponse.json({ error: showable(e) }, { status: 400 }); }
}
