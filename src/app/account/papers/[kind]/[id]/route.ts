import { NextRequest, NextResponse } from 'next/server';
import { server } from '@/lib/db';
import { signInFor } from '@/features/client/sign-in';
import { clientEmail } from '@/server/client';
import { paperPdf, type Paper } from '@/server/paper-pdf';

// A quote, invoice or receipt as a PDF, for the signed-in client it belongs to only (the database checks the owner).
export async function GET(request: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const email = await clientEmail();
  if (!email) return NextResponse.redirect(new URL(signInFor(request.nextUrl.pathname + request.nextUrl.search), request.url));
  const p = await server<Paper | null>('client_paper', { email, kind, id });
  if (!p) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(Buffer.from(await paperPdf(p)), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="cleanguys-${p.kind}-${p.number.replace(/[^A-Za-z0-9-]/g, '')}.pdf"`, 'cache-control': 'private, no-store' } });
}
