import { server } from '@/lib/db';
import { paperFile, type Paper } from '@/server/paper-pdf';
import { subSession } from '@/server/sub';

// The company's own approved statement as a PDF: the database finds the company from the session.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await subSession(), { id } = await params;
  if (!session) return new Response('Sign in first.', { status: 401 });
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const p = await server<Paper | null>('sub_statement_paper', { session, id }).catch(() => null);
  return p ? paperFile(p) : new Response('Not found', { status: 404 });
}
