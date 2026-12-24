// The words of the Admin pages (/admin/**), shared by the website pages and the native app (REQ-094): the app reads them
// through its API (src/features/mobile/slices/admin.ts), so a word changes in one place. Pure data, no imports.

/** The Admin menu: the site's sidebar, then the Admin entries of the staff menu. */
export const ADMIN_NAV: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/jobs', label: 'Jobs' },
  { href: '/admin/quotes', label: 'Quotes' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/staff/subcontractors', label: 'Subcontractors' },
  { href: '/admin/sites', label: 'Partner sites' },
  { href: '/admin/fleets', label: 'Old crew list' },
  { href: '/admin/invoices', label: 'Invoices' },
  { href: '/admin/financials', label: 'Financials' },
  { href: '/admin/services', label: 'Services' },
  { href: '/admin/self-healing', label: 'Self-healing' },
  { href: '/admin/reply-channels', label: 'Reply channels' },
  { href: '/admin/lens', label: 'Lens' },
  { href: '/admin/settings', label: 'Settings' },
  { href: '/admin/payouts', label: 'Payouts to banks' },
  { href: '/admin/staff-access', label: 'Staff access' },
  { href: '/admin/logs', label: 'Logs' },
  { href: '/admin/audit', label: 'Audit' },
  { href: '/admin/academy', label: 'Academy setup' },
  { href: '/admin/deck', label: 'Investor deck' },
  { href: '/admin/investors', label: 'Investors' }
];

export const JOB_STATUSES = ['requested', 'quoted', 'quote_accepted', 'scheduled', 'assigned', 'en_route', 'in_progress', 'completed', 'invoiced', 'paid', 'cancelled'] as const;
/** The status filters of the Jobs list ('' is All). */
export const JOB_FILTERS = ['', 'requested', 'scheduled', 'in_progress', 'completed', 'invoiced', 'paid', 'cancelled'] as const;
export const SERVICE_UNITS = ['per_visit', 'per_sqft', 'per_hour', 'quote_required'] as const;

export const ADMIN_COPY = {
  dashboard: { title: 'Dashboard', active: 'Active Jobs', pending: 'Pending Requests', completedToday: 'Completed Today', revenue: 'Revenue This Month',
    attention: 'Jobs Needing Attention', attentionEmpty: 'All clear', upcoming: 'Upcoming Jobs', upcomingEmpty: 'No upcoming jobs', unassigned: 'Unassigned' },
  jobs: { title: 'Jobs', all: 'All', empty: 'No jobs found', notSet: 'Not set',
    cols: { number: 'Job #', service: 'Service', customer: 'Customer', fleet: 'Fleet', date: 'Date', status: 'Status', amount: 'Amount' } },
  job: { title: 'Job', details: 'Job Details', serviceType: 'Service Type', customer: 'Customer', address: 'Address', scheduled: 'Scheduled', quoted: 'Quoted', final: 'Final Amount',
    customerNotes: 'Customer Notes', controls: 'Admin Controls', status: 'Status', fleet: 'Assign Fleet', unassigned: 'Unassigned', internalNotes: 'Internal Notes',
    save: 'Save Changes', saving: 'Saving...', createInvoice: 'Create Invoice', photos: 'Photos', items: 'Line Items',
    itemCols: { description: 'Description', qty: 'Qty', unit: 'Unit Price', total: 'Total' }, time: 'Time Entries', timeIn: 'In', timeOut: 'Out',
    messages: 'Messages', messagesEmpty: 'No messages yet', messagePlaceholder: 'Type a message...', send: 'Send', notSet: 'Not set', notFound: 'That job was not found.' },
  customers: { title: 'Customers', empty: 'No customers yet', notSet: 'Not set', commercial: 'Commercial', residential: 'Residential',
    cols: { name: 'Name', email: 'Email', phone: 'Phone', city: 'City', type: 'Type', joined: 'Joined' } },
  financials: { title: 'Financials', total: 'Total Revenue (All Time)', outstanding: 'Outstanding', fees: 'Platform Fees (This Month)', payouts: 'Fleet Payouts (This Month)',
    recent: 'Recent Payments', empty: 'No payments yet', notSet: 'Not set' },
  fleets: { title: 'Fleets', fleetsTab: 'fleets', applicationsTab: 'applications', empty: 'No fleets', applicationsEmpty: 'No pending applications', notSet: 'Not set',
    connected: 'Connected', approve: 'Approve', suspend: 'Suspend', save: 'Save', services: 'Services', areas: 'Areas', experience: 'yrs experience', approveApplication: 'Approve to onboard', decline: 'Decline', reason: 'Reason the applicant reads',
    cols: { fleet: 'Fleet', plan: 'Plan', status: 'Status', fee: 'Fee %', rating: 'Rating', payout: 'Old payout account', actions: 'Actions' } },
  invoices: { title: 'Invoices', empty: 'No invoices', notSet: 'Not set', markPaid: 'Mark Paid',
    cols: { job: 'Job', customer: 'Customer', amount: 'Amount', status: 'Status', due: 'Due', actions: 'Actions' } },
  services: { title: 'Services Catalog', unread: 'The catalogue could not be read. Reload the page to try again.', add: 'Add Service', newTitle: 'New Service', name: 'Name', basePrice: 'Base Price', description: 'Description', save: 'Save', cancel: 'Cancel',
    edit: 'Edit', active: 'Active', inactive: 'Inactive', notSet: 'Not set', cols: { name: 'Name', price: 'Base Price', unit: 'Unit', active: 'Active', actions: 'Actions' } },
  quoteRates: { title: 'Instant estimate rates', sub: 'The quote form shows a price range for a service once it has a starting price and a spread. Leave them empty and the form shows no price. Four storeys or more, commercial sites and a size with no percent always wait for the written quote.',
    base: 'Starting price ($)', storey: 'Each extra storey ($)', storeyHint: '0 if the price is the same', size: 'Add for size (%)', spread: 'Spread (%)', spreadHint: '15 shows 15 percent below to 15 above', save: 'Save', on: 'Shown', off: 'Not shown', empty: 'No service is active.' },
  audit: { title: 'Audit log', sub: 'Who did what. Entries cannot be changed or removed.', people: 'People', everyone: 'Everyone', ended: 'ended', lastSignIn: 'last sign-in',
    latest: 'latest entries', empty: 'Nothing recorded yet.' },
  replyChannels: { title: 'Reply channels', sub: 'Every message gets a reply within its window. A late one opens a To do.' },
  lens: { title: 'Lens', sub: 'Where people click, where they get stuck and how far they read on the public pages. Watch a live visitor\'s page.' },
  logs: { title: 'Logs', sub: 'What the site did by itself, newest first.', emails: 'Emails', emailsEmpty: 'No email has been queued yet.', tasks: 'Scheduled tasks',
    tasksEmpty: 'No task has run yet. The server calls the tick every minute.', checks: 'Site checks', checksEmpty: 'No check has run yet.', errors: 'Page errors',
    errorsEmpty: 'No page error has been reported.', bugs: 'Bug reports', bugsEmpty: 'No bug has been reported.', custom: 'custom', staff: 'Staff', seen: 'seen' },
  payouts: { title: 'Payouts to banks', sub: 'Verify a company\'s bank account, then payouts Finance approves go through Airwallex after the hold. Nothing is sent without an approval.',
    sending: 'Sending', on: 'On: approved payouts are sent through Airwallex.', off: 'Off: nothing is sent through Airwallex; every payout is paid by hand.', turnOn: 'Turn on', turnOff: 'Turn off',
    banks: 'Bank accounts to verify', approveTitle: 'Payouts to approve', none: 'None waiting.', verify: 'Verified with the company', company: 'Company', payee: 'Payee', approve: 'Approve',
    byHand: 'No verified bank account: paid by hand', failed: 'Failed payouts' },
  settings: { title: 'Settings', sub: 'Changes apply at once and are recorded in the audit log.', save: 'Save', on: 'On', off: 'Off', legal: 'Terms and privacy', approve: 'Approve',
    draft: 'draft, waiting for approval', approved: 'approved',
    sections: { business: 'Business', email: 'Email', leads: 'Leads and follow-up', security: 'Limits', visitors: 'Visitors', services: 'Services and prices', search: 'Search pages', careers: 'Careers', privacy: 'Privacy', reviews: 'Reviews', rewards: 'Rewards', social: 'Social plan' } as Record<string, string> },
  sites: { title: 'Partner sites', notReady: 'Sites can go live once the address root is set in Settings. Until then companies can build their site as a draft.',
    floors: 'Minimum prices (before tax)', floorsSub: 'A partner site cannot sell a service below its minimum, and a service with no minimum cannot be sold on partner sites at all.',
    floorLabel: 'minimum ($)', closed: 'not open for partner sites', save: 'Save', empty: 'No company has made a site yet.', ownFee: 'Own fee (percent, empty for the standard)',
    saveFee: 'Save the fee', unpause: 'Unpause (back to draft)', pause: 'Pause the site', reason: 'Reason' },
  staffAccess: { title: 'Staff access', suspended: 'Suspended', empty: 'Nobody is suspended.', restore: 'Restore access', everyone: 'Everyone', never: 'never signed in',
    lastUsed: 'last used', chats: 'work chats', chatsNone: 'work chats not confirmed', since: 'since', asked: 'asked for access back' }
} as const;

/** The line under Partner sites, with its numbers. */
export const sitesSub = (feePct: number, root: string, domainPrice: string, graceDays: number) =>
  `Subcontractors' own booking sites. Standard platform fee ${feePct} percent of the price before tax. Free addresses: name.${root || 'not set'}. Own domain: ${domainPrice} a month, ${graceDays} days of grace after a failed payment (Settings, section partner sites).`;
/** The line under Staff access, with the days. */
export const staffAccessSub = (days: number) => `A staff account that is not used for ${days} days in a row is suspended (warned by email first). Admins are never suspended. Change the days in Settings, section staff.`;
