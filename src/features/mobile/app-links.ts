// Universal links and app links for the native app (apps/cleanguys-native, bundle and package ca.cleanguys.app): the two
// files the stores read from cleanguys.ca/.well-known. Pure (app-links.test.ts). With no Apple Team ID or Android
// fingerprint set the files answer 404, so the site never claims a link it cannot back.
export const APP_ID = 'ca.cleanguys.app';
/** Every site path the app opens as its own screen: the crew sign-in link from the email and each pattern of the slices'
 *  `links` (apps/cleanguys-native/src/slices). ':name' is one path segment, '*' the rest of the path. app-links.test.ts
 *  checks this list against the slices and against the Android filters in app.json. */
export const APP_PATHS: readonly string[] = [
  '/subcontractor/sign-in', '/subcontractor/sign-in/*',
  // client: the account, the quote form and every private link page from an email or a text
  '/account', '/account/request', '/account/history', '/account/notifications', '/account/guide', '/account/settings', '/account/documents', '/account/jobs/:id', '/gift-cards', '/refer/:token',
  '/quote', '/my-request/:token', '/call/:token', '/q/:token', '/sign/:token', '/pay/:token', '/invoice/:token', '/review/:token', '/tip/:token',
  // crew
  '/subcontractor', '/subcontractor/jobs', '/subcontractor/jobs/:id', '/subcontractor/earnings', '/subcontractor/statements', '/subcontractor/calendar', '/subcontractor/onboarding',
  '/subcontractor/guide', '/subcontractor/site', '/subcontractor/site/leads/:id',
  // fleet and investor
  '/fleet', '/fleet/jobs', '/fleet/jobs/:id', '/fleet/earnings', '/fleet/account', '/investor', '/investor/documents', '/investor/updates',
  // public pages
  '/services', '/services/:service', '/services/:service/:place', '/locations/:city', '/commercial', '/about', '/careers', '/contact', '/faq', '/answers', '/answers/:slug',
  '/how-it-works', '/guide', '/privacy', '/terms', '/cancellation-policy', '/blog', '/blog/:slug', '/notes', '/notes/:slug', '/in', '/in/:place',
  '/get/*', '/versus/*', '/become-a-subcontractor', '/link-expired', '/unsubscribe', '/search', '/areas',
  '/wl/:host', '/wl/:host/quote', '/wl/:host/privacy', '/wl/:host/services/:slug', '/wl/:host/missing',
  // staff, staff pages and Admin
  '/staff-restore', '/staff', '/staff/jobs', '/staff/jobs/:id', '/staff/quotes', '/staff/quotes/:id', '/staff/leads', '/staff/leads/:id', '/staff/disputes',
  '/staff/disputes/:id', '/staff/subcontractors', '/staff/subcontractors/:id', '/staff/check-ins', '/staff/schedule', '/staff/payments', '/staff/payouts', '/staff/invoices', '/staff/statements', '/staff/expenses',
  '/staff/accounting', '/staff/kpis', '/staff/tips', '/staff/reviews', '/staff/approvals', '/staff/promos', '/staff/listings', '/staff/social', '/staff/incidents', '/staff/referrals', '/staff/crew-leads', '/staff/gift-cards',
  '/staff/unanswered', '/staff/agents', '/staff/bug-reports', '/staff/no-access', '/staff/company-documents', '/staff/documents', '/staff/documents/:id', '/staff/supplier-prices', '/staff/seo', '/staff/messages', '/staff/inbox', '/staff/work-chats',
  '/staff/chat', '/staff/todos', '/staff/data-checks', '/staff/search', '/staff/games', '/staff/guide', '/staff/live', '/staff/alerts', '/staff/academy',
  '/staff/academy/:slug', '/staff/visitors',
  '/admin', '/admin/jobs', '/admin/jobs/:id', '/admin/quotes', '/admin/customers', '/admin/merge', '/admin/financials', '/admin/fleets', '/admin/invoices', '/admin/services',
  '/admin/audit', '/admin/logs', '/admin/payouts', '/admin/settings', '/admin/sites', '/admin/agreements', '/admin/staff-access', '/admin/self-healing', '/admin/reply-channels', '/admin/files', '/admin/lens', '/admin/agents', '/admin/academy',
  '/admin/deck', '/admin/investors'
];

/** A pattern as Apple matches it: a parameter is any text ('*' matches across slashes, so it also covers the rest). */
export const applePattern = (p: string) => p.split('/').map((s) => (s.startsWith(':') ? '*' : s)).join('/');
/** A pattern as an Android intent filter matches it: an exact `path`, or a `pathPattern` with '.*' for each parameter. */
export const androidData = (p: string): { scheme: 'https'; host: 'cleanguys.ca'; path?: string; pathPattern?: string } =>
  /[:*]/.test(p) ? { scheme: 'https', host: 'cleanguys.ca', pathPattern: p.split('/').map((s) => (s.startsWith(':') || s === '*' ? '.*' : s)).join('/') } : { scheme: 'https', host: 'cleanguys.ca', path: p };

export function appleAssociation(teamId: string | undefined): object | null {
  if (!teamId || !/^[A-Z0-9]{10}$/.test(teamId)) return null;
  return { applinks: { details: [{ appIDs: [`${teamId}.${APP_ID}`], components: APP_PATHS.map((p) => ({ '/': applePattern(p) })) }] } };
}

export function assetLinks(fingerprints: string | undefined): object[] | null {
  const list = (fingerprints ?? '').split(',').map((f) => f.trim().toUpperCase()).filter(Boolean);
  if (!list.length || !list.every((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f))) return null;
  return [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: list } }];
}
