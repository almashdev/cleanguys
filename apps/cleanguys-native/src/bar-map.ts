// The buttons of the bar at the top of every screen, named once for the whole app (pure, tested in bar-map.test.ts: a new
// screen has to be named here). What each button does is in top-bar.ts; one that is not there now (no chat, no guide, no
// phone line) is left out by itself. Call stands only where the person is a customer or a crew: the tabs and pages of staff and investors have none.
import type { BarMap, BarPlan } from '@almash/kit/native-app/bar-map';

const LEAD = ['portals'];
const PUBLIC_TAB: BarPlan = { lead: LEAD, main: ['call', 'chat', 'search'], more: ['help', 'settings'] };
const CLIENT_TAB: BarPlan = { lead: LEAD, main: ['call', 'chat', 'help'], more: ['alerts', 'settings'] };
const CREW_TAB: BarPlan = { lead: LEAD, main: ['call', 'chat', 'help', 'settings'] };
const INVESTOR_TAB: BarPlan = { lead: LEAD, main: ['chat', 'help', 'settings'] };
const STAFF_TAB: BarPlan = { lead: LEAD, main: ['search', 'alerts', 'help'], more: ['chat', 'settings'] };
/** A page opened over the tabs: the way back at the left, and what its bar always had. */
const PAGE: BarPlan = { main: ['call', 'chat', 'help'] };
const STAFF_PAGE: BarPlan = { main: ['chat', 'help'], more: ['search', 'alerts'] };
const INVESTOR_PAGE: BarPlan = { main: ['chat', 'help'] };

const each = (keys: string[], plan: BarPlan): BarMap => Object.fromEntries(keys.map((k) => [k, plan]));
const tabs = (view: string, ids: string[], plan: BarPlan) => each([...ids, 'all'].map((t) => `${view}:${t}`), plan);

/** What stands for a screen that no page of the website has (Settings, the sign-in): its own name. */
export const appPath = (screen: string) => `/app/${screen}`;

export const BAR: BarMap = {
  ...tabs('public', ['home', 'services', 'quote', 'account'], PUBLIC_TAB),
  ...tabs('client', ['home', 'history', 'request', 'updates'], CLIENT_TAB),
  ...tabs('crew', ['today', 'jobs', 'calendar', 'earnings'], CREW_TAB),
  ...tabs('fleet', ['dashboard', 'jobs', 'earnings'], CREW_TAB),
  ...tabs('investor', ['home', 'documents', 'updates'], INVESTOR_TAB),
  ...tabs('staff', ['overview', 'leads', 'quotes', 'payments', 'payouts', 'jobs', 'schedule', 'todos', 'inbox'], STAFF_TAB),
  ...each(['/services', '/services/[service]', '/services/[service]/[place]', '/locations/[city]', '/commercial', '/about', '/careers', '/contact', '/faq', '/answers', '/answers/[slug]', '/how-it-works', '/guide', '/privacy', '/terms',
    '/cancellation-policy', '/blog', '/blog/[slug]', '/notes', '/notes/[slug]', '/in', '/in/[place]', '/get/*', '/versus/*', '/become-a-subcontractor', '/link-expired', '/unsubscribe', '/search', '/areas',
    '/quote', '/gift-cards', '/refer/[token]', '/my-request/[token]', '/call/[token]', '/q/[token]', '/sign/[token]', '/pay/[token]', '/invoice/[token]', '/review/[token]', '/tip/[token]'], PAGE),
  // a partner's own site carries the partner's name: our line is not rung from there
  ...each(['/wl/[host]', '/wl/[host]/quote', '/wl/[host]/privacy', '/wl/[host]/services/[slug]', '/wl/[host]/missing'], { main: ['chat', 'help'] }),
  ...each(['/account', '/account/request', '/account/history', '/account/notifications', '/account/guide', '/account/settings', '/account/jobs/[id]', '/account/documents'], PAGE),
  ...each(['/subcontractor', '/subcontractor/jobs', '/subcontractor/jobs/[id]', '/subcontractor/earnings', '/subcontractor/statements', '/subcontractor/calendar', '/subcontractor/onboarding', '/subcontractor/guide', '/subcontractor/site', '/subcontractor/site/leads/[id]'], PAGE),
  ...each(['/fleet', '/fleet/jobs', '/fleet/jobs/[id]', '/fleet/earnings', '/fleet/account'], PAGE),
  ...each(['/investor', '/investor/documents', '/investor/updates'], INVESTOR_PAGE),
  ...each(['/staff-restore', '/staff', '/staff/*', '/admin', '/admin/*'], STAFF_PAGE),
  // the screens of the app alone
  ...each(['Home', 'QuoteRequest', 'NeedAccount', 'Account', 'Settings', 'CrewSettings'].map(appPath), PAGE),
  ...each([appPath('InvestorSettings')], INVESTOR_PAGE),
  ...each(['StaffSettings', 'StaffSignIn', 'StaffHistory', 'StaffAside', 'AdminOutreach'].map(appPath), STAFF_PAGE)
};
