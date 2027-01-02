import { documents } from '@/integrations/esign';
import { missingFile } from '@/server/files-kept';
import { staff } from '@/server/session';
import { mayOpenFile } from '@/server/staff-files';

// A private file for staff: subcontractor documents, photos of a quote request, job photos, fee and claim evidence and partner logos, never a public link.
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const me = await staff();
  if (!me) return new Response('Sign in first.', { status: 401 });
  const key = (await params).key.join('/');
  if (!mayOpenFile(me.role, key)) return new Response('Not found', { status: 404 });
  const f = await documents().get(key);
  if (!f) return missingFile(key);
  return new Response(new Blob([f.body as BlobPart], { type: f.contentType }), { headers: { 'content-type': f.contentType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
}
