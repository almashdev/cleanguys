// The one menu of the staff portal and the Admin pages, in groups by the work. The database checks every page again; this
// list only hides what a role cannot use.
export interface MenuItem { href: string; label: string; roles?: readonly string[] }
export interface MenuGroup { title: string; items: readonly MenuItem[] }
const A = ['admin'] as const;
const SELL = ['admin', 'sales'] as const;
const DESK = ['admin', 'sales', 'dispatch'] as const;
const ALL = ['admin', 'sales', 'dispatch', 'finance'] as const;
/** Live chat is for the people who answer clients (0067): the page, its address and the app ask this. */
export const mayChat = (role: string): boolean => (DESK as readonly string[]).includes(role);
const RUN = ['admin', 'dispatch'] as const;
const MONEY = ['admin', 'finance'] as const;

/** May this role open the address? By the closest menu line; an address no line covers may be opened. */
export const mayOpen = (role: string, url: string): boolean => {
  const path = url.split(/[?#]/)[0]!, near = STAFF_MENU.flatMap((g) => g.items).filter((i) => path === i.href || path.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return !near?.roles || near.roles.includes(role);
};

export const STAFF_MENU: readonly MenuGroup[] = [
  { title: 'Today', items: [
    { href: '/staff', label: 'Overview' },
    { href: '/staff/todos', label: 'To do' },
    { href: '/staff/alerts', label: 'Alerts' },
    { href: '/staff/agents', label: 'Agents' },
    { href: '/staff/inbox', label: 'Inbox', roles: ALL },
    { href: '/staff/unanswered', label: 'Unanswered', roles: DESK },
    { href: '/staff/live', label: 'Live' },
    { href: '/staff/search', label: 'Search', roles: ALL }
  ] },
  { title: 'Clients', items: [
    { href: '/staff/leads', label: 'Leads', roles: SELL },
    { href: '/staff/quotes', label: 'Quotes', roles: SELL },
    { href: '/staff/chat', label: 'Live chat', roles: DESK },
    { href: '/staff/visitors', label: 'Visitors', roles: SELL },
    { href: '/staff/reviews', label: 'Reviews', roles: DESK },
    { href: '/staff/documents', label: 'Documents to sign', roles: ALL },
    { href: '/admin/customers', label: 'Clients', roles: A },
    { href: '/admin/merge', label: 'Merge accounts', roles: A }
  ] },
  { title: 'Jobs', items: [
    { href: '/staff/jobs', label: 'Jobs', roles: ALL },
    { href: '/staff/schedule', label: 'Schedule', roles: ALL },
    { href: '/staff/incidents', label: 'Problems', roles: RUN },
    { href: '/staff/subcontractors', label: 'Subcontractors', roles: ALL },
    { href: '/staff/supplier-prices', label: 'Supplier prices', roles: ['admin', 'dispatch', 'finance'] },
    { href: '/staff/check-ins', label: 'Check-ins', roles: RUN }
  ] },
  { title: 'Money', items: [
    { href: '/staff/payments', label: 'Payments', roles: MONEY },
    { href: '/staff/invoices', label: 'Invoices to anyone', roles: MONEY },
    { href: '/staff/payouts', label: 'Payouts', roles: MONEY },
    { href: '/staff/statements', label: 'Company statements', roles: MONEY },
    { href: '/staff/expenses', label: 'Expenses' },
    { href: '/admin/payouts', label: 'Payouts to banks', roles: A },
    { href: '/staff/approvals', label: 'Approvals', roles: MONEY },
    { href: '/staff/accounting', label: 'Accounting', roles: MONEY },
    { href: '/staff/tips', label: 'Tips' },
    { href: '/staff/disputes', label: 'Disputes', roles: MONEY },
    { href: '/staff/gift-cards', label: 'Gift cards', roles: ['admin', 'finance', 'sales'] },
    { href: '/admin/invoices', label: 'All invoices', roles: A },
    { href: '/admin/financials', label: 'Financials', roles: A }
  ] },
  { title: 'Growth', items: [
    { href: '/staff/kpis', label: 'Numbers', roles: ['admin', 'finance', 'sales'] },
    { href: '/staff/seo', label: 'SEO' },
    { href: '/staff/listings', label: 'Listings', roles: DESK },
    { href: '/staff/social', label: 'Social plan', roles: SELL },
    { href: '/staff/referrals', label: 'Referral partners', roles: ['admin', 'finance', 'sales'] },
    { href: '/staff/crew-leads', label: 'Crew companies to call', roles: DESK },
    { href: '/staff/promos', label: 'Promo codes', roles: A },
    { href: '/staff/games', label: 'Prize games', roles: SELL },
    { href: '/admin/sites', label: 'Partner sites', roles: A }
  ] },
  { title: 'Admin', items: [
    { href: '/admin', label: 'Jobs and money', roles: A },
    { href: '/admin/jobs', label: 'Job records', roles: A },
    { href: '/admin/services', label: 'Services', roles: A },
    { href: '/admin/agreements', label: 'Agreements', roles: A },
    { href: '/admin/fleets', label: 'Old crew list', roles: A },
    { href: '/admin/settings', label: 'Settings', roles: A },
    { href: '/admin/staff-access', label: 'Staff access', roles: A },
    { href: '/staff/company-documents', label: 'Company documents', roles: A },
    { href: '/admin/files', label: 'Files kept', roles: A },
    { href: '/admin/investors', label: 'Investors', roles: A },
    { href: '/admin/deck', label: 'Investor deck', roles: A }
  ] },
  { title: 'System', items: [
    { href: '/staff/data-checks', label: 'Data checks', roles: ALL },
    { href: '/admin/self-healing', label: 'Self-healing', roles: A },
    { href: '/admin/agents', label: 'Agent switches', roles: A },
    { href: '/admin/reply-channels', label: 'Reply channels', roles: A },
    { href: '/admin/lens', label: 'Lens', roles: A },
    { href: '/admin/logs', label: 'Logs', roles: A },
    { href: '/admin/audit', label: 'Audit', roles: A }
  ] },
  { title: 'Help', items: [
    { href: '/staff/guide', label: 'Guide' },
    { href: '/staff/academy', label: 'Academy' },
    { href: '/admin/academy', label: 'Academy setup', roles: A },
    { href: '/staff/work-chats', label: 'Work chats' },
    { href: '/staff/bug-reports', label: 'Bug reports' }
  ] }
];

export const staffMenu = (role: string): MenuGroup[] => STAFF_MENU
  .map((g) => ({ title: g.title, items: g.items.filter((i) => !i.roles || i.roles.includes(role)) }))
  .filter((g) => g.items.length > 0);
/** The bar at the foot of a phone: the pages each role opens most, then the whole menu. */
export const STAFF_TABS: Record<string, readonly string[]> = {
  admin: ['/staff', '/staff/todos', '/staff/leads', '/staff/jobs'],
  sales: ['/staff', '/staff/todos', '/staff/leads', '/staff/quotes'],
  dispatch: ['/staff', '/staff/todos', '/staff/schedule', '/staff/jobs'],
  finance: ['/staff', '/staff/todos', '/staff/payments', '/staff/payouts']
};
