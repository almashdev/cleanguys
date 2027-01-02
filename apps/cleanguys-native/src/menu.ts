// What each person can open, in groups, for the All tab (pure, so it is tested against the link table without React
// Native). The tabs hold the everyday pages; everything else is here, a search away.
import { menuFor, type StaffRole } from './api/staff.ts';

export type IconName = 'home' | 'services' | 'quote' | 'user' | 'all' | 'history' | 'bell' | 'calendar' | 'jobs' | 'money' | 'today' | 'crew' | 'folder' | 'chat' | 'mail' | 'todo' | 'chart' | 'search' | 'settings'
  | 'book' | 'map' | 'star' | 'shield' | 'globe' | 'phone' | 'alert' | 'gift' | 'exit' | 'tools' | 'next' | 'down' | 'back' | 'check' | 'help';
export interface Item { href: string; label: string; detail?: string; icon: IconName }
export interface Group { title: string; items: Item[] }
/** The portals a phone can show: the public pages, or one of the sign-ins. */
export type ViewId = 'public' | 'client' | 'crew' | 'fleet' | 'investor' | 'staff';

const i = (href: string, label: string, icon: IconName, detail?: string): Item => ({ href, label, icon, ...(detail ? { detail } : {}) });
/** Offered only while gift cards are on sale or a card is still out (the page says which). */
export const GIFTS: Item = i('/gift-cards', 'Gift cards', 'gift', 'Give one, or check a balance');
const HELP: Group = { title: 'Help', items: [i('/contact', 'Contact us', 'phone', 'Call, text or write'), i('/faq', 'Questions and answers', 'help')] };

const PUBLIC: Group[] = [
  { title: 'Book', items: [i('/quote', 'Get a quote', 'quote', 'Free, by email or phone'), i('/services', 'Services', 'services'), i('/commercial', 'Commercial cleaning', 'jobs'), i('/areas', 'Areas we serve', 'map'), i('/how-it-works', 'How it works', 'check'), GIFTS] },
  { title: 'About CleanGuys', items: [i('/about', 'About us', 'home'), i('/blog', 'Blog', 'book'), i('/notes', 'Notes', 'folder'), i('/careers', 'Careers', 'crew'), i('/become-a-subcontractor', 'Become a subcontractor', 'tools')] },
  { ...HELP, items: [...HELP.items, i('/guide', 'Client guide', 'book'), i('/search', 'Search the site', 'search')] },
  { title: 'Policies', items: [i('/cancellation-policy', 'Cancellation policy', 'calendar'), i('/terms', 'Terms', 'folder'), i('/privacy', 'Privacy', 'shield')] }
];
const CLIENT: Group[] = [
  { title: 'Your account', items: [i('/account', 'Home', 'home'), i('/account/request', 'Ask for a quote', 'quote'), i('/account/history', 'History', 'history', 'Past jobs, invoices and quotes'), i('/account/documents', 'Documents', 'folder', 'Agreements, quotes, invoices and receipts'), i('/account/notifications', 'Updates', 'bell', 'Everything we sent you'), i('/account/settings', 'Your details', 'user', 'Name, phone, texts, delete account')] },
  { title: 'Services', items: [i('/services', 'All services', 'services'), i('/areas', 'Areas we serve', 'map'), GIFTS] },
  { ...HELP, items: [i('/account/guide', 'Guide', 'book', 'How to use your account'), ...HELP.items, i('/cancellation-policy', 'Cancellation policy', 'calendar')] }
];
const CREW: Group[] = [
  { title: 'Work', items: [i('/subcontractor', 'Today', 'today'), i('/subcontractor/jobs', 'Jobs', 'jobs'), i('/subcontractor/calendar', 'Calendar', 'calendar', 'Hours, teams and time off'), i('/subcontractor/earnings', 'Earnings', 'money', 'Payouts and tips'), i('/subcontractor/statements', 'Statements', 'folder', 'One page a month')] },
  { title: 'Your company', items: [i('/subcontractor/onboarding', 'Account', 'user', 'Details, documents, payout account, agreement'), i('/subcontractor/site', 'My site', 'globe', 'Your own booking site and its requests')] },
  { title: 'Help', items: [i('/subcontractor/guide', 'Guide', 'book', 'How to take offers, run a job and get paid'), i('/contact', 'Contact us', 'phone')] }
];
const FLEET: Group[] = [{ title: 'Your fleet', items: [i('/fleet', 'Home', 'home'), i('/fleet/jobs', 'Jobs', 'jobs'), i('/fleet/earnings', 'Earnings', 'money'), i('/fleet/account', 'Account', 'user', 'Plan, logo and phone alerts')] }, { title: 'Help', items: [i('/contact', 'Contact us', 'phone')] }];
const INVESTOR: Group[] = [{ title: 'Investor portal', items: [i('/investor', 'Home', 'home'), i('/investor/documents', 'Documents', 'folder'), i('/investor/updates', 'Updates', 'bell')] }, { title: 'Help', items: [i('/contact', 'Contact us', 'phone')] }];

const ICON: Record<string, IconName> = {
  '/staff': 'home', '/staff/todos': 'todo', '/staff/live': 'today', '/staff/unanswered': 'alert', '/staff/inbox': 'mail', '/staff/chat': 'chat', '/staff/search': 'search', '/staff/leads': 'user', '/staff/listings': 'map', '/staff/social': 'globe',
  '/staff/quotes': 'quote', '/staff/jobs': 'jobs', '/staff/schedule': 'calendar', '/staff/subcontractors': 'crew', '/staff/reviews': 'star', '/staff/company-documents': 'folder', '/staff/documents': 'quote', '/staff/supplier-prices': 'money', '/staff/check-ins': 'phone', '/staff/incidents': 'alert', '/staff/kpis': 'chart',
  '/staff/payments': 'money', '/staff/invoices': 'quote', '/staff/statements': 'folder', '/staff/expenses': 'money', '/staff/tips': 'gift', '/staff/payouts': 'money', '/staff/accounting': 'chart', '/staff/approvals': 'check', '/staff/disputes': 'shield', '/staff/data-checks': 'check', '/staff/visitors': 'globe', '/staff/seo': 'search', '/staff/games': 'gift',
  '/staff/alerts': 'bell', '/staff/guide': 'book', '/staff/academy': 'star', '/staff/work-chats': 'chat', '/staff/bug-reports': 'tools', '/admin': 'chart', '/staff/promos': 'gift', '/staff/gift-cards': 'gift', '/staff/referrals': 'user', '/staff/crew-leads': 'crew'
};
const STAFF_GROUPS: Array<[string, string[]]> = [
  ['Now', ['/staff', '/staff/todos', '/staff/live', '/staff/inbox', '/staff/unanswered', '/staff/chat', '/staff/alerts', '/staff/search']],
  ['Leads and quotes', ['/staff/leads', '/staff/quotes', '/staff/documents', '/staff/referrals', '/staff/crew-leads', '/staff/visitors', '/staff/reviews']],
  ['Jobs and crews', ['/staff/jobs', '/staff/schedule', '/staff/subcontractors', '/staff/supplier-prices', '/staff/check-ins', '/staff/incidents', '/staff/data-checks']],
  ['Money', ['/staff/payments', '/staff/invoices', '/staff/payouts', '/staff/statements', '/staff/expenses', '/staff/approvals', '/staff/disputes', '/staff/accounting', '/staff/kpis', '/staff/tips', '/staff/gift-cards', '/admin']],
  ['Growth', ['/staff/listings', '/staff/social', '/staff/seo', '/staff/games', '/staff/promos']],
  ['Team and help', ['/staff/work-chats', '/staff/guide', '/staff/academy', '/staff/company-documents', '/staff/bug-reports']]
];
const ADMIN: Group[] = [
  { title: 'Admin: business', items: [i('/admin/jobs', 'All jobs', 'jobs'), i('/admin/customers', 'Customers', 'user'), i('/admin/merge', 'Merge accounts', 'user'), i('/admin/financials', 'Financials', 'chart'), i('/admin/invoices', 'All invoices', 'quote'), i('/admin/payouts', 'Payouts to banks', 'money'), i('/admin/services', 'Services and prices', 'services'), i('/admin/sites', 'Partner sites', 'globe'), i('/admin/agreements', 'Agreements', 'quote'), i('/admin/fleets', 'Old crew list', 'crew')] },
  { title: 'Admin: people and records', items: [i('/admin/staff-access', 'Staff access', 'shield'), i('/admin/academy', 'Academy setup', 'star'), i('/admin/audit', 'Audit', 'history'), i('/admin/logs', 'Logs', 'folder'), i('/admin/investors', 'Investors', 'user'), i('/admin/deck', 'Investor deck', 'folder')] },
  { title: 'Admin: system', items: [i('/admin/settings', 'Business settings', 'settings'), i('/admin/reply-channels', 'Reply channels', 'chat'), i('/admin/files', 'Files kept', 'folder'), i('/admin/self-healing', 'Self-healing', 'tools'), i('/admin/lens', 'Lens', 'search')] }
];

/** The staff pages one role may open, grouped (the site's menu rule decides; a page no group names lands in the last). */
export function staffGroups(role: StaffRole | null): Group[] {
  const may = menuFor(role); const named = new Set(STAFF_GROUPS.flatMap(([, l]) => l));
  const out = STAFF_GROUPS.map(([title, hrefs], n) => ({
    title,
    items: [...hrefs.flatMap((h) => may.filter((m) => m.href === h)), ...(n === STAFF_GROUPS.length - 1 ? may.filter((m) => !named.has(m.href)) : [])].map((m) => i(m.href, m.label, ICON[m.href] ?? 'folder'))
  }));
  return [...out, ...(role === 'admin' ? ADMIN : [])].filter((g) => g.items.length);
}
/** The first staff role of a sign-in's functions, Admin first. */
export const staffRole = (fns: string[]): StaffRole | null => (['admin', 'dispatch', 'sales', 'finance'] as const).find((r) => fns.includes(r)) ?? null;

export function groupsFor(view: ViewId, role: StaffRole | null = null): Group[] {
  switch (view) {
    case 'client': return CLIENT; case 'crew': return CREW; case 'fleet': return FLEET; case 'investor': return INVESTOR;
    case 'staff': return staffGroups(role); case 'public': return PUBLIC;
  }
}
/** The groups that match the words typed: every word must be in the label, the detail or the group's title. */
export function findIn(groups: Group[], q: string): Group[] {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) return groups;
  return groups.map((g) => ({ ...g, items: g.items.filter((x) => { const t = `${x.label} ${x.detail ?? ''} ${g.title}`.toLowerCase(); return w.every((y) => t.includes(y)); }) })).filter((g) => g.items.length);
}

export const VIEW_LABEL: Record<ViewId, string> = { public: 'CleanGuys', client: 'My account', crew: 'Crew', fleet: 'Fleet', investor: 'Investor', staff: 'Staff' };
/** The site path each portal starts at. */
export const VIEW_BASE: Record<ViewId, string> = { public: '', client: '/account', crew: '/subcontractor', fleet: '/fleet', investor: '/investor', staff: '/staff' };
/** The portals this phone can show, the person's own first; the public pages are always last. */
export const viewsFor = (roles: string[]): ViewId[] => [...(['staff', 'crew', 'fleet', 'client', 'investor'] as const).filter((r) => roles.includes(r)), 'public'];
