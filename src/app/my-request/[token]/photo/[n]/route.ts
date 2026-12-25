import { quotePhoto } from '@/server/quote-photos';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; n: string }> }) {
  const { token, n } = await params;
  const f = await quotePhoto(token, n).catch(() => null);
  if (!f) return new Response('Not found', { status: 404 });
  return new Response(new Blob([f.body as BlobPart], { type: f.contentType }), { headers: { 'content-type': f.contentType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'content-disposition': 'inline' } });
}
