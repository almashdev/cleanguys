import { pageField } from '@almash/kit/track';
import { clientErrorKind } from '@almash/kit/client-error';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { rateKey } from '@/server/request';

// A page error seen in a browser: path and message only (cut short), counted, rate limited. No personal data.
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { path?: string; message?: string; digest?: string };
    const path = pageField(b.path) ?? '/', message = String(b.message ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').slice(0, 300);
    await server('client_error_add', { path, message, digest: b.digest, rate_key: await rateKey(req.headers) });
    // a real crash of the site's own code (kit clientErrorKind) adds to the open To do of its error (0063)
    if (clientErrorKind({ message, origin: env.siteOrigin }) === 'crash') await server('kit_site_error_log', { p: { kind: 'crash', path, message, digest: b.digest } });
  } catch { /* never an error for the visitor */ }
  return new Response(null, { status: 204 });
}
