import { pageField } from '@almash/kit/track';
import { clientErrorKind, withPart } from '@almash/kit/client-error';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { rateKey } from '@/server/request';

// A page error seen in a browser: path, message (cut short) and the part of the site that failed, counted, rate limited. No personal data.
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { path?: string; message?: string; digest?: string; stack?: unknown };
    const stack = typeof b.stack === 'string' ? b.stack.slice(0, 4000) : null;
    const path = pageField(b.path) ?? '/', message = String(b.message ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').slice(0, 300);
    await server('client_error_add', { path, message, digest: b.digest, rate_key: await rateKey(req.headers) });
    // a real crash of the site's own code (kit clientErrorKind) adds to the open To do of its error (0063)
    if (clientErrorKind({ message, stack, origin: env.siteOrigin }) === 'crash') await server('kit_site_error_log', { p: { kind: 'crash', path, message: withPart(message, stack, env.siteOrigin), digest: b.digest } });
  } catch { /* never an error for the visitor */ }
  return new Response(null, { status: 204 });
}
