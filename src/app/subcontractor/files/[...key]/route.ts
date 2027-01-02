import { server } from '@/lib/db';
import { documents } from '@/integrations/esign';
import { missingFile } from '@/server/files-kept';
import { subSession } from '@/server/sub';

// A company's own private file: its documents and the photos of its own jobs. The database says which keys it may open.
const KEY = /^(sub-docs|job-photos|site-logos)\/[a-z0-9/-]+\.(jpg|png|pdf)$/;
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const session = await subSession();
  if (!session) return new Response('Sign in first.', { status: 401 });
  const key = (await params).key.join('/');
  if (!KEY.test(key)) return new Response('Not found', { status: 404 });
  const ok = await server<{ ok: boolean }>('sub_file_ok', { session, key }).then((r) => r.ok).catch(() => false);
  if (!ok) return new Response('Not found', { status: 404 });
  const f = await documents().get(key);
  if (!f) return missingFile(key);
  return new Response(new Blob([f.body as BlobPart], { type: f.contentType }), { headers: { 'content-type': f.contentType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
}
