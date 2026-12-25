import { addQuotePhoto } from '@/server/quote-photos';

// One photo for a request that was just sent (or from its private page). The request's private token is the key.
export async function POST(req: Request) {
  const f = await req.formData().catch(() => null);
  if (!f) return Response.json({ ok: false, message: 'The photo could not be read. Try again.' }, { status: 400 });
  const r = await addQuotePhoto(String(f.get('token') ?? ''), f.get('file'), req.headers);
  // 503: nothing is wrong with the photo, the page's queue sends it again
  return Response.json(r, { status: r.ok ? 200 : r.again ? 503 : 422, headers: { 'cache-control': 'no-store' } });
}
