import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createShield, crossSiteRefusal, crossSiteWriteRefused, cspHeader, DEFAULT_PORTAL_SEGMENTS, newNonce, securityHeaders, shieldResponse, unusedFrameworkPath } from '@almash/kit/security';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { PRIVATE_PATHS } from '@/lib/site';

// Runs before every page and route: the cross-site write guard, the bot shield, a nonce content security policy and
// the other security headers, noindex on private pages, and the schema marker on every response.
const shield = createShield({ portalSegments: [...DEFAULT_PORTAL_SEGMENTS, 'fleet', 'my-request', 'unsubscribe', 'q', 'sign', 'pay', 'invoice'], queryViewPattern: /^\/(services|locations|blog)(\/|$)/ }).shield;
const isPrivate = (path: string) => PRIVATE_PATHS.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)));
const https = process.env.INSECURE_COOKIES !== '1';

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const base: Record<string, string> = { 'x-almash-schema': SCHEMA_MARKER, ...securityHeaders() };
  if (!https) delete base['Strict-Transport-Security'];

  if (unusedFrameworkPath(path)) return new NextResponse('Not found', { status: 404, headers: base });
  // the hub reaches /internal/ on the private network only: anything that came through the public proxy gets 404
  if (path.startsWith('/internal/') && (req.headers.has('cf-ray') || req.headers.has('cf-connecting-ip') || req.headers.has('x-almash-edge'))) {
    return new NextResponse('Not found', { status: 404, headers: base });
  }
  // the public host as the visitor's browser sees it (Caddy passes it on); the server's own listen address is not it
  const publicHost = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  if (crossSiteWriteRefused(req.method, `https://${publicHost}${path}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'))) return crossSiteRefusal(base);
  const s = shield(req.method, req.url, req.headers.get('user-agent'));
  if (s.kind !== 'pass') return shieldResponse(s, base);

  const nonce = newNonce();
  const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? [new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin] : [];
  const csp = cspHeader(nonce, { turnstile: true, stripe: path.startsWith('/pay/') || path.startsWith('/account') || path.startsWith('/fleet'), connectOrigins: supabaseOrigin, imgOrigins: supabaseOrigin, upgrade: https });
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('x-path', path); // the page asked for, set here (never taken from the request) for the academy gate in the staff layout
  headers.set('content-security-policy', csp);
  let res = NextResponse.next({ request: { headers } });

  // The existing client and crew portals keep their Supabase session fresh here (they move to the door in R2 and R3).
  if ((path.startsWith('/account') || path.startsWith('/fleet')) && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: { headers } });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        }
      }
    });
    const { data: { user } } = await supabase.auth.getUser();
    const login = path.startsWith('/fleet') ? '/fleet/login' : '/account/login';
    if (!user && path !== login) return NextResponse.redirect(new URL(login, req.url), { headers: base });
  }

  for (const [k, v] of Object.entries(base)) res.headers.set(k, v);
  res.headers.set('content-security-policy', csp);
  if (isPrivate(path)) res.headers.set('x-robots-tag', 'noindex, nofollow');
  return res;
}

export const config = { matcher: ['/((?!_next/static|favicon.ico|images/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)', '/robots.txt', '/sitemap.xml', '/llms.txt'] };
