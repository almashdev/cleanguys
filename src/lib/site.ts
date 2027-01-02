import { type SiteSeo } from '@almash/kit/seo';

// The site as search engines and share cards see it. The origin comes from the environment so a local or staging
// build names itself; everything else an Admin may change is a row in app.settings (see src/server/facts.ts).
export const SITE_ORIGIN = (process.env.SITE_ORIGIN ?? 'https://cleanguys.ca').replace(/\/$/, '');
export const SITE: SiteSeo = {
  origin: SITE_ORIGIN,
  name: 'CleanGuys',
  titleSuffix: ' | CleanGuys',
  locale: 'en-CA',
  defaultImage: '/images/hero-bg.jpg',
  logo: '/logo-on-light.png'
};
export const BRAND = { teal: '#0EA5A0', tealDark: '#0B7F7B', ink: '#0F172A', paper: '#FFFFFF', mist: '#F1F5F9' } as const;
/** Paths search engines must not index or crawl. One list for robots.txt, the headers and the audit. */
export const PRIVATE_PATHS = ['/admin', '/investor', '/staff', '/staff-restore', '/account', '/fleet', '/subcontractor', '/sign-in', '/sso', '/api/', '/internal/', '/auth/', '/my-request', '/call/', '/unsubscribe', '/q/', '/sign/', '/document/', '/pay/', '/invoice/', '/review/', '/refer/', '/tip/', '/link-expired'] as const;
/** One rule for noindex (the proxy), the visitor beacon and the chat bubble: a page that is somebody's own. */
export const isPrivatePath = (path: string): boolean => PRIVATE_PATHS.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)));
