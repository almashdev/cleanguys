import { NextRequest, NextResponse } from 'next/server';
import { documents } from '@/integrations/esign';
import { server } from '@/lib/db';
import { signInFor } from '@/features/client/sign-in';
import { clientEmail } from '@/server/client';

// A signed agreement, for the signed-in client it belongs to only (the database checks the owner).
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = await clientEmail();
  if (!email) return NextResponse.redirect(new URL(signInFor(request.nextUrl.pathname + request.nextUrl.search), request.url));
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse('Not found', { status: 404 });
  const d = await server<{ storage_key: string; content_type: string; filename: string } | null>('client_document', { email, id });
  const file = d ? await documents().get(d.storage_key) : null;
  if (!d || !file) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(Buffer.from(file.body), { headers: { 'content-type': d.content_type, 'content-disposition': `inline; filename="${d.filename.replace(/[^a-z0-9._-]/gi, '')}"`, 'cache-control': 'private, no-store' } });
}
