import { server } from '@/lib/db';
import { rateKey } from '@/server/request';

// A page error seen in a browser: path and message only (cut short), counted, rate limited. No personal data.
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { path?: string; message?: string; digest?: string };
    await server('client_error_add', { path: String(b.path ?? '/').split('?')[0], message: String(b.message ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').slice(0, 300), digest: b.digest, rate_key: await rateKey(req.headers) });
  } catch { /* never an error for the visitor */ }
  return new Response(null, { status: 204 });
}
