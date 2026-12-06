import { door } from '@/lib/db';
import { documents } from '@/integrations/esign';
import { staff } from '@/server/session';

// One version of a company document, for an Admin only (the database refuses anyone else). It always downloads, under a sandboxing policy.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await staff();
  const { id } = await params;
  if (!s || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  let f: { key: string; content_type: string; title: string; version: number };
  try { f = await door<typeof f>(s, 'admin_read', 'company_document_file', { id }); } catch { return new Response('Not found', { status: 404 }); }
  const got = await documents().get(f.key);
  if (!got) return new Response('Not found', { status: 404 });
  const name = `${f.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'document'}-v${f.version}.${f.key.split('.').pop()}`;
  return new Response(new Blob([got.body as BlobPart], { type: f.content_type }), { headers: { 'content-type': f.content_type, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'x-robots-tag': 'noindex' } });
}
