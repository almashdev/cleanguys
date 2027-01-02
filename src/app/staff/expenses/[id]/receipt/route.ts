import { door } from '@/lib/db';
import { documents } from '@/integrations/esign';
import { staff } from '@/server/session';

// The receipt of one expense, for Finance, Admin and the person who sent it (the database decides). It always downloads.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await staff(), { id } = await params;
  if (!s || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const f = await door<{ key: string; name: string; content_type: string } | null>(s, 'staff_read', 'expense_file', { id }).catch(() => null);
  const got = f ? await documents().get(f.key) : null;
  if (!f || !got) return new Response('Not found', { status: 404 });
  return new Response(new Blob([got.body as BlobPart], { type: f.content_type }), { headers: { 'content-type': f.content_type, 'content-disposition': `attachment; filename="${f.name.replace(/[^\w.() -]+/g, '').replace(/\.[^.]*$/, '') || 'receipt'}.${f.key.split('.').pop()}"`,
    'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'x-robots-tag': 'noindex' } });
}
