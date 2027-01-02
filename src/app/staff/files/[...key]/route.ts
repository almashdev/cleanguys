import { documents } from '@/integrations/esign';
import { missingFile } from '@/server/files-kept';
import { staff } from '@/server/session';

// A private file for staff: subcontractor documents, photos of a quote request, job photos, fee and claim evidence and partner logos, never a public link.
const KEY = /^(sub-docs|job-photos|quote-photos|site-logos|evidence)\/[a-z0-9/-]+\.(jpg|png|pdf)$/;
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  if (!(await staff())) return new Response('Sign in first.', { status: 401 });
  const key = (await params).key.join('/');
  if (!KEY.test(key)) return new Response('Not found', { status: 404 });
  const f = await documents().get(key);
  if (!f) return missingFile(key);
  return new Response(new Blob([f.body as BlobPart], { type: f.contentType }), { headers: { 'content-type': f.contentType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
}
