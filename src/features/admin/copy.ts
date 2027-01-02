// The words of the Admin pages (/admin/**), shared by the website pages and the native app (REQ-094): the app reads them
// through its API (src/features/mobile/slices/admin.ts), so a word changes in one place. Pure data, no imports.

/** The Admin menu: the site's sidebar, then the Admin entries of the staff menu. */
export const ADMIN_NAV: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/jobs', label: 'Jobs' },
  { href: '/admin/quotes', label: 'Quotes' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/admin/merge', label: 'Merge accounts' },
  { href: '/staff/subcontractors', label: 'Subcontractors' },
  { href: '/admin/sites', label: 'Partner sites' },
  { href: '/admin/agreements', label: 'Agreements' },
  { href: '/admin/fleets', label: 'Old crew list' },
  { href: '/admin/invoices', label: 'Invoices' },
  { href: '/admin/financials', label: 'Financials' },
  { href: '/admin/services', label: 'Services' },
  { href: '/admin/self-healing', label: 'Self-healing' },
  { href: '/admin/reply-channels', label: 'Reply channels' },
  { href: '/admin/lens', label: 'Lens' },
  { href: '/admin/agents', label: 'Agents' },
  { href: '/admin/settings', label: 'Settings' },
  { href: '/admin/files', label: 'Files kept' },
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
/** A job that is still open here; invoiced, paid and cancelled come from the invoice, the payment and the cancellation. */
export const JOB_WORKING: readonly string[] = JOB_STATUSES.slice(0, 8);
/** The statuses an Admin can choose for a job. The crew's steps are put right on the job in the staff portal, with a reason (0272). */
export const jobChoices = (status: string): readonly string[] => { const byHand: readonly string[] = JOB_STATUSES.slice(0, 5); return byHand.includes(status) ? byHand : [status]; };

export const ADMIN_COPY = {
  dashboard: { title: 'Dashboard', sub: 'The jobs, the requests and the money received today and this month.', active: 'Active jobs', pending: 'New requests', completedToday: 'Finished today', revenue: 'Received this month',
    attention: 'Jobs that wait for you', attentionEmpty: 'Nothing waits. New requests and quotes show here.', upcoming: 'Next visits', upcomingEmpty: 'No visit is booked yet.', unassigned: 'No crew yet', all: 'All jobs' },
  jobs: { title: 'Jobs', sub: 'Every job, newest first. Open one to see its photos, messages and hours.', all: 'All', empty: 'No jobs here.', emptyFor: 'No job matches that search.', notSet: 'Not set', noCrew: 'No crew yet', noDate: 'No date yet', add: 'New job', find: 'Find a job', findHint: 'Job number, client, email, street', search: 'Search', clear: 'Clear',
    cols: { number: 'Job', service: 'Service', customer: 'Client', fleet: 'Crew', date: 'Date', status: 'Status', amount: 'Amount' } },
  job: { title: 'Job', details: 'Job details', serviceType: 'Service', customer: 'Client', address: 'Address', scheduled: 'Date', quoted: 'Quoted', final: 'Final amount',
    customerNotes: 'Notes from the client', controls: 'Crew, status and notes', status: 'Status', fleet: 'Crew', unassigned: 'No crew yet', internalNotes: 'Staff notes (the client does not see these)',
    save: 'Save', saving: 'Saving', saved: 'Saved.', createInvoice: 'Make the invoice', invoiced: 'Invoice made and emailed to the client.', openInvoice: 'Open invoice', photos: 'Photos', photosEmpty: 'No photos yet. The crew adds them before and after the work.', items: 'What is included',
    itemCols: { description: 'Description', qty: 'Quantity', unit: 'Unit price', total: 'Total' }, time: 'Hours', timeEmpty: 'The crew has not clocked in yet.', timeIn: 'In', timeOut: 'Out', stillIn: 'Still clocked in',
    messages: 'Messages', messagesEmpty: 'No messages yet.', messagePlaceholder: 'Write to the crew', send: 'Send', sent: 'Sent.', notSet: 'Not set', notFound: 'That job was not found.',
    closed: 'This job is closed. Its status and its crew stay as they are.', staffPortal: 'Schedule, offer, take a payment or cancel', back: 'All jobs' },
  customers: { title: 'Clients', sub: 'Everyone who asked for a quote or booked, newest first.', empty: 'No clients yet.', emptyFor: 'No client matches that search.', notSet: 'Not set', commercial: 'Business', residential: 'Home', find: 'Find a client', findHint: 'Name, email, phone, city', search: 'Search', clear: 'Clear', jobs: 'See the jobs',
    cols: { name: 'Name', email: 'Email', phone: 'Phone', city: 'City', type: 'Type', joined: 'Since', jobs: 'Jobs' } },
  look: { see: 'See their account', ended: 'Your look at the account has ended. Nothing was changed.' },
  merge: { title: 'Merge accounts', sub: 'One person with two accounts becomes one. You see what changes first, both addresses are told by email, and you can take it back.', find: 'Find an account', findHint: 'Name, email or phone', search: 'Search', clear: 'Clear',
    pairs: 'These look like one person', noPairs: 'No two accounts share a phone number or a mailbox.', look: 'Look at the merge', keep: 'Keep this account', into: 'Merge this one into it', noneFound: 'No account matches that search.', results: 'Accounts found',
    step2: 'Now find the other account of', kept: 'This account stays', gone: 'This one joins it', swap: 'Swap the two', moves: 'What moves', nothing: 'Nothing: the account is empty.', fills: 'What is filled, because it was empty', checks: 'Check first',
    signIn: 'The person can then sign in with either address, so be sure that both are theirs.', go: 'Merge the two accounts', done: 'Merged. Both addresses were told by email.', past: 'Merges', noPast: 'No accounts were merged yet.', undo: 'Take it back', undone: 'Taken back. Both addresses were told by email.', wasUndone: 'Taken back', jobs: 'jobs', since: 'since' },
  financials: { title: 'Money', sub: 'Payments received less refunds. Tips are not counted: they go to the crews.', total: 'Received, all time', outstanding: 'Invoiced and not paid', fees: 'Our share this month', payouts: 'Crew payouts this month',
    recent: 'Latest payments', empty: 'No payments yet.', notSet: 'Not set' },
  fleets: { title: 'Crews', terms: 'Changes to the terms', termsNew: 'Announce a change', termsSend: 'Tell every company', termsWhat: 'What changes', termsDetail: 'The change in full', termsFrom: 'From', termsOff: 'taken back', termsRead: 'Read it', termsCancel: 'Take it back', sub: 'The companies that do the work, and the ones that asked to join.', fleetsTab: 'Crews', applicationsTab: 'Applications to answer', empty: 'No crew yet.', applicationsEmpty: 'No application waits for an answer.', notSet: 'Not set', open: 'Open in the staff portal',
    connected: 'Connected', approve: 'Turn on', suspend: 'Suspend', suspendReason: 'Reason the company reads', pausedFor: 'Reason', save: 'Save the fee', services: 'Services', areas: 'Areas', experience: 'years of experience', approveApplication: 'Approve', decline: 'Decline', reason: 'Reason the applicant reads',
    cols: { fleet: 'Crew', plan: 'Plan', status: 'Status', fee: 'Our fee (percent)', rating: 'Rating', payout: 'Old payout account', actions: 'Actions' } },
  demo: { title: 'App store reviewer', sub: 'Apple and Google try every page of the app before it goes live, and crews have no password to give them. A code opens a made-up company in the app, with no real job, client or payout. It ends by itself after 30 days.',
    make: 'Make a code', made: (code: string) => `The code is ${code}. Copy it now: it is not shown again. In the app: Sign in, Crew company, I have a code.`, stop: 'Stop', stopped: 'Stopped. Whoever used it is signed out.', works: 'Works until', used: 'last used', unused: 'not used yet' },
  invoices: { title: 'Invoices', sub: 'Newest first. To take a payment, open the job in the staff portal: the client then gets a receipt.', all: 'All', empty: 'No invoices here.', notSet: 'Not set', view: 'See the invoice', takePayment: 'Take a payment', cancel: 'Cancel the invoice', cancelled: 'Invoice cancelled.', late: 'late',
    cols: { job: 'Job', customer: 'Client', amount: 'Amount', status: 'Status', due: 'Due', actions: 'Actions' } },
  services: { title: 'Services', sub: 'The services on the website, with the price each page starts from.', name: 'Name', basePrice: 'From price ($, empty for none)', unit: 'Unit, like per visit', description: 'Description', save: 'Save', saved: 'Saved. The website shows it now.', cancel: 'Cancel',
    edit: 'Edit', active: 'On the website', inactive: 'Hidden', notSet: 'No price', empty: 'No services yet.', cols: { name: 'Name', price: 'From', unit: 'Unit', active: 'On the website', actions: 'Actions' } },
  quoteRates: { title: 'Instant estimate rates', sub: 'A spread of 0 is a set price: clients see it and book the service themselves. Any other spread shows a range. Leave them empty and the form shows no price. Four storeys or more, commercial sites and a size with no percent always wait for the written quote.',
    base: 'Starting price ($)', storey: 'Each extra storey ($)', storeyHint: '0 if the price is the same', size: 'Add for size (%)', spread: 'Spread (%)', spreadHint: '0 is a set price. 15 shows 15 percent below to 15 above', covers: 'What it covers', coversHint: 'Shown with the price: outside only', save: 'Save', on: 'Shown', set: 'Set price', off: 'Not shown', empty: 'No service is active.' },
  audit: { title: 'Audit log', sub: 'Who did what. Entries cannot be changed or removed.', people: 'People', everyone: 'Everyone', ended: 'ended', lastSignIn: 'last sign-in',
    latest: 'latest entries', empty: 'Nothing recorded yet.' },
  replyChannels: { title: 'Reply channels', sub: 'Every message gets a reply within its window. A late one opens a To do.' },
  files: { title: 'Files kept', sub: 'How long photos and documents are kept, and what would be deleted after that.', on: 'Deleting is on', off: 'Deleting is off', turnOn: 'Delete these files, and later ones on time', turnOff: 'Stop deleting',
    switchNote: 'Deleted files cannot be brought back. Look at the list below first. A new keep time turns this off again, so you always see the new list before anything goes.',
    kinds: 'Keep times', save: 'Save', never: 'Signed agreements, invoices, receipts, company documents and the books are never deleted here.', would: 'Would be deleted', wouldEmpty: 'No file is past its time.', since: 'past its time since', job: 'job', first: 'The 100 oldest are shown.',
    stays: 'Past their time, but kept', staysEmpty: 'Nothing is kept for an open matter.', holds: 'Legal holds', holdsEmpty: 'No job is on hold. Staff put a hold on from the job page.', end: 'End the hold', endWhy: 'Why it ends' },
  lens: { title: 'Lens', sub: 'Where people click, where they get stuck and how far they read on the public pages. Watch a live visitor\'s page.' },
  logs: { title: 'Logs', undelivered: 'Emails that do not arrive', undeliveredEmpty: 'Every address we wrote to works.', bounced: 'came back', complained: 'marked as spam', allow: 'Allow again', sub: 'What the site did by itself, newest first.', emails: 'Emails', emailsEmpty: 'No email has been queued yet.', tasks: 'Scheduled tasks',
    tasksEmpty: 'No task has run yet. Jobs start within a minute of the server.', checks: 'Site checks', checksEmpty: 'No check has run yet.', errors: 'Page errors',
    errorsEmpty: 'No page error has been reported.', bugs: 'Bug reports', bugsEmpty: 'No bug has been reported.', custom: 'custom', staff: 'Staff', seen: 'seen' },
  payouts: { title: 'Payouts to banks', sub: 'Verify a company\'s bank account, then payouts Finance approves go through Airwallex after the hold. Nothing is sent without an approval.',
    sending: 'Sending', on: 'On: approved payouts are sent through Airwallex.', off: 'Off: nothing is sent through Airwallex; every payout is paid by hand.', turnOn: 'Turn on', turnOff: 'Turn off',
    banks: 'Bank accounts to verify', approveTitle: 'Payouts to approve', none: 'None waiting.', verify: 'Verified with the company', company: 'Company', payee: 'Payee', approve: 'Approve',
    byHand: 'No verified bank account: paid by hand', failed: 'Payouts that did not go', release: 'Release', cancel: 'Cancel', why: 'Why' },
  settings: { title: 'Settings', sub: 'Changes apply at once and are recorded in the audit log.', save: 'Save', on: 'On', off: 'Off', legal: 'Terms and privacy', approve: 'Approve',
    draft: 'draft, waiting for approval', approved: 'approved',
    sections: { business: 'Business', email: 'Email', files: 'Files kept', leads: 'Leads and follow-up', security: 'Limits', visitors: 'Visitors', services: 'Services and prices', search: 'Search pages', careers: 'Careers', privacy: 'Privacy', reviews: 'Reviews', rewards: 'Rewards', referral: 'Refer a friend', season: 'Seasonal reminders', gift_cards: 'Gift cards', problems: 'Problems after a job', social: 'Social plan', weather: 'Weather', referrals: 'Referral partners',
      accounting: 'Accounting', disputes: 'Disputes', fees: 'Fees', games: 'Prize games', listings: 'Listings', partner_sites: 'Partner sites', payments: 'Payments', quotes: 'Quotes', scheduling: 'Scheduling', staff: 'Staff', subcontractors: 'Subcontractors', texts: 'Texts', tips: 'Tips' } as Record<string, string> },
  sites: { title: 'Partner sites', notReady: 'Sites can go live once the address root is set in Settings. Until then companies can build their site as a draft.',
    floors: 'Minimum prices (before tax)', floorsSub: 'A partner site cannot sell a service below its minimum, and a service with no minimum cannot be sold on partner sites at all.',
    floorLabel: 'minimum ($)', closed: 'not open for partner sites', save: 'Save', empty: 'No company has made a site yet.', ownFee: 'Own fee (percent, empty for the standard)',
    saveFee: 'Save the fee', pro: 'Include Pro', proEnd: 'Take Pro back', proUntil: 'Until (empty: no end)', proNote: 'Note (optional)', proOn: 'Pro is included at no charge. The company is told.', proOff: 'Pro is taken back. The company is told.', unpause: 'Unpause (back to draft)', pause: 'Pause the site', reason: 'Reason' },
  staffAccess: { title: 'Staff access', suspended: 'Suspended', empty: 'Nobody is suspended.', restore: 'Restore access', everyone: 'Everyone', never: 'never signed in',
    lastUsed: 'last used', chats: 'work chats', chatsNone: 'work chats not confirmed', since: 'since', asked: 'asked for access back' }
} as const;

/** The line under Partner sites, with its numbers. */
export const sitesSub = (feePct: number, root: string, domainPrice: string, graceDays: number) =>
  `Subcontractors' own booking sites. Standard platform fee ${feePct} percent of the price before tax. Free addresses: name.${root || 'not set'}. Pro: ${domainPrice} a month, ${graceDays} days of grace after a failed payment (Settings, section partner sites).`;
export interface SitePlanRow { domain: string | null; domain_status: string | null; domain_live: boolean; domain_verified: boolean; before_plans: boolean;
  plan: { status: string; source: string; price_cents: number; period_end: string | null; grace_until: string | null; note: string | null } | null }
/** A site's plan and its own domain in one line, for the Admin's page and the phone app. */
export function sitePlanLine(r: SitePlanRow): string {
  const day = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-CA', { dateStyle: 'medium', timeZone: 'America/Toronto' }) : '');
  const p = r.plan;
  const plan = p?.source === 'granted' ? `Pro, included${p.period_end ? ` until ${day(p.period_end)}` : ''}${p.note ? ` (${p.note})` : ''}` : p?.status === 'past_due' ? `Pro, payment failed, on until ${day(p.grace_until)}` : p?.status === 'canceling' ? `Pro, ends ${day(p.period_end)}`
    : p ? `Pro, renews ${day(p.period_end)}` : r.domain_status && r.domain_status !== 'ended' ? `Own domain paid by the month (from before Pro): ${r.domain_status.replace('_', ' ')}` : `Free${r.before_plans ? ', from before the plans' : ''}`;
  return `${plan}${r.domain ? ` · ${r.domain}: ${r.domain_live ? 'serving' : r.domain_verified ? 'proven, not serving' : 'not proven'}` : ''}`;
}
/** The line under Staff access, with the days. */
export const staffAccessSub = (days: number) => `A staff account that is not used for ${days} days in a row is suspended (warned by email first). Admins are never suspended. Change the days in Settings, section staff.`;
