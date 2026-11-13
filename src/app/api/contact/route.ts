import { captureForm } from '@/server/capture';

// Public form endpoint. Same-origin only (the proxy refuses cross-site writes); bot check and rate limit inside.
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; } catch { return Response.json({ ok: false, message: 'The form could not be read. Try again.' }, { status: 400 }); }
  const r = await captureForm('contact', body ?? {}, req.headers);
  return Response.json(r, { status: r.ok ? 200 : 422, headers: { 'cache-control': 'no-store' } });
}
