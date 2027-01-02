import { server } from '@/lib/db';
import { busy } from '@/server/pay-link';
import { paperFile, type Paper } from '@/server/paper-pdf';

// The invoice as a PDF for whoever holds its private link, the same key that opens the page.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) return new Response('Not found', { status: 404 });
  if (await busy('invoice-pdf', 40)) return new Response('Too many downloads in a short time. Try again in a little while.', { status: 429 });
  const p = await server<Paper | null>('invoice_paper', { token });
  return p ? paperFile(p) : new Response('Not found', { status: 404 });
}
