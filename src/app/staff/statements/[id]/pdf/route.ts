import { door } from '@/lib/db';
import { paperFile, type Paper } from '@/server/paper-pdf';
import { staff } from '@/server/session';

// A company's monthly statement as a PDF, for Finance and Admin (the database checks the role).
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await staff(), { id } = await params;
  if (!s || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const p = await door<Paper | null>(s, 'staff_read', 'statement_paper', { id }).catch(() => null);
  return p ? paperFile(p) : new Response('Not found', { status: 404 });
}
