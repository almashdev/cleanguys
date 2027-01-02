import { serverFetch } from '@/lib/supabase/auth-fetch';
import { LOOKING, lookRefuses, VIEW_COOKIE } from '@/lib/view-cookie';
import { SESSION_COOKIE } from '@/lib/supabase/cookie';
import { signInService } from '@/lib/supabase/service';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createShield, crossSiteRefusal, crossSiteWriteRefused, cspHeader, DEFAULT_PORTAL_SEGMENTS, newNonce, safeNext, securityHeaders, shieldResponse, unusedFrameworkPath } from '@almash/kit/security';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { isPrivatePath } from '@/lib/site';

// Runs before every page and route: the cross-site write guard, the bot shield, a nonce content security policy and
// the other security headers, noindex on private pages, and the schema marker on every response.
const shield = createShield({ portalSegments: [...DEFAULT_PORTAL_SEGMENTS, 'fleet', 'subcontractor', 'staff-restore', 'my-request', 'call', 'unsubscribe', 'q', 'sign', 'pay', 'invoice', 'review', 'refer', 'tip'], queryViewPattern: /^\/(services|locations|blog)(\/|$)/ }).shield;
const https = process.env.INSECURE_COOKIES !== '1';

// Partner sites (0038): any host that is not CleanGuys' own is a partner site candidate. Its public pages are served
// from /wl (the database decides which live site the host is); the private client pages (/q, /sign, /pay, /invoice)
// work on it in the partner's brand; everything else on a partner host is missing. /wl is never reached directly.
const OWN_HOSTS = (() => {
  const h = new URL(process.env.SITE_ORIGIN ?? 'https://cleanguys.ca').host.toLowerCase();
  return new Set([h, `www.${h}`, 'localhost', '127.0.0.1']);
})();
const hostOnly = (h: string) => h.toLowerCase().replace(/:\d+$/, '');
export function isPartnerHost(host: string): boolean {
  const h = hostOnly(host);
  return !OWN_HOSTS.has(h) && !OWN_HOSTS.has(host.toLowerCase()) && h.includes('.') && /^[a-z0-9.-]+$/.test(h);
}
/** Where a path on a partner host is served from, or null when it passes through as it is. */
export function partnerPath(path: string): string | null {
  if (/^\/(q|sign|pay|invoice|tip|review)\/[^/]+$/.test(path) || path.startsWith('/api/') || path.startsWith('/internal/') || path === '/healthz' || path.startsWith('/_next/')) return null;
  // a path already served from /wl (the rewritten request can pass through the proxy again) stays where it is
  if (path === '/wl' || path.startsWith('/wl/')) return null;
  if (path === '/') return '/wl';
  if (path === '/quote' || path === '/privacy' || path === '/robots.txt' || path === '/sitemap.xml' || /^\/services\/[a-z0-9-]{2,60}$/.test(path)) return `/wl${path}`;
  return '/wl/missing';
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const base: Record<string, string> = { 'x-almash-schema': SCHEMA_MARKER, ...securityHeaders() };
  if (!https) delete base['Strict-Transport-Security'];
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  const partner = isPartnerHost(host);
  if (!partner && (path === '/wl' || path.startsWith('/wl/'))) return new NextResponse('Not found', { status: 404, headers: base });

  if (unusedFrameworkPath(path)) return new NextResponse('Not found', { status: 404, headers: base });
  // the hub reaches /internal/ on the private network only: anything that came through the public proxy gets 404
  if (path.startsWith('/internal/') && (req.headers.has('cf-ray') || req.headers.has('cf-connecting-ip') || req.headers.has('x-almash-edge'))) {
    return new NextResponse('Not found', { status: 404, headers: base });
  }
  // the public host as the visitor's browser sees it (Caddy passes it on); the server's own listen address is not it
  const publicHost = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  if (crossSiteWriteRefused(req.method, `https://${publicHost}${path}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'))) return crossSiteRefusal(base);
  // an Admin who looks at an account changes nothing (src/lib/view-cookie.ts). An action's page shows a text/plain answer as it is
  if (req.cookies.has(VIEW_COOKIE(https)) && lookRefuses(req.method, path, req.headers.get('referer'))) {
    const headers = { ...base, 'cache-control': 'no-store' };
    return path.startsWith('/api/') ? NextResponse.json({ ok: false, error: LOOKING, message: LOOKING }, { status: 403, headers }) : new NextResponse(LOOKING, { status: 403, headers: { ...headers, 'content-type': 'text/plain' } });
  }
  const s = shield(req.method, req.url, req.headers.get('user-agent'));
  if (s.kind !== 'pass') return shieldResponse(s, base);

  const nonce = newNonce();
  const service = signInService();
  const pay = path.startsWith('/pay/');
  // the PDF pages: pdf.js reads some scanned pictures (JPEG 2000) with WebAssembly. Without it such a page shows blank.
  const wasm = /^\/(document\/|staff\/documents(\/|$)|staff\/supplier-prices|vendor\/pdfjs\/)/.test(path);
  const csp = withAirwallex(cspHeader(nonce, { turnstile: true, wasm, imgOrigins: service ? [new URL(service.url).origin] : [], upgrade: https }), pay);
  const headers = new Headers(req.headers);
  headers.delete('x-wl-host');
  if (partner) headers.set('x-wl-host', hostOnly(host));
  headers.set('x-nonce', nonce);
  headers.set('x-path', path); // the page asked for, set here (never taken from the request) for the academy gate in the staff layout
  headers.set('content-security-policy', csp);
  const to = partner ? partnerPath(path) : null;
  let res = to ? NextResponse.rewrite(new URL(to + req.nextUrl.search, req.url), { request: { headers } }) : NextResponse.next({ request: { headers } });

  // The client and older crew portals keep their sign-in session fresh here.
  if (!partner && (path.startsWith('/account') || path.startsWith('/fleet')) && service) {
    const supabase = createServerClient(service.url, service.key, {
      global: { fetch: serverFetch },
      cookieOptions: SESSION_COOKIE,
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          // the page reads the fresh session too, not the one it just replaced
          headers.set('cookie', req.cookies.toString());
          res = NextResponse.next({ request: { headers } });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        }
      }
    });
    const { data: { user } } = await supabase.auth.getUser();
    const login = path.startsWith('/fleet') ? '/fleet/login' : '/account/login';
    // these run signed out: the page of the emailed link, and the Almash login's two routes, which finish the sign-in themselves (REQ-114)
    // an Admin who looks at an account has no client sign-in: the layout asks the database if the look is open
    const look = req.cookies.has(VIEW_COOKIE(https));
    if (!user && !look && path !== login && path !== '/account/login/link' && !path.startsWith('/account/almash/')) {
      const to = new URL(login, req.url);
      // the page they wanted opens after the sign-in; a form or an app's fetch is not a page
      if (req.method === 'GET' && path !== login.replace('/login', '')) to.searchParams.set('next', safeNext(path + req.nextUrl.search, login.replace('/login', '')));
      return NextResponse.redirect(to, { headers: base });
    }
  }

  for (const [k, v] of Object.entries(base)) res.headers.set(k, v);
  res.headers.set('content-security-policy', csp);
  if (pay) res.headers.set('permissions-policy', 'camera=(self), microphone=(self), geolocation=(self), payment=(self "https://checkout.airwallex.com" "https://static.airwallex.com"), usb=(), interest-cohort=()');
  if (isPrivatePath(path) || (partner && to === '/wl/missing')) res.headers.set('x-robots-tag', 'noindex, nofollow');
  return res;
}

export const config = { matcher: ['/((?!_next/static|images/|live-map/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)', '/robots.txt', '/sitemap.xml', '/llms.txt', '/indexnow.txt'] };

/** Airwallex's payment form (REQ-064: card, Apple Pay and Google Pay in Airwallex's own frames) loads on the pay page only:
 *  its script, frames and calls are added to the kit's CSP for that page. Every other page keeps the kit policy as it is. */
function withAirwallex(csp: string, on: boolean): string {
  if (!on) return csp;
  const add = (d: string, origins: string) => (c: string) => c.startsWith(`${d} `) ? `${c} ${origins}` : c;
  const awx = 'https://*.airwallex.com';
  const fns = [add('script-src', `${awx} https://pay.google.com https://applepay.cdn-apple.com`), add('connect-src', awx), add('frame-src', `${awx} https://pay.google.com`)];
  return csp.split('; ').map((c) => fns.reduce((x, f) => f(x), c).replace("frame-src 'none' ", 'frame-src ')).join('; ');
}
