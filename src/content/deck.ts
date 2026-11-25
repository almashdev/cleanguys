import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: 'CleanGuys',
  title: 'CleanGuys: investor deck',
  asOf: '2026-11-14',
  slides: [
    { kind: 'title', title: 'CleanGuys', subtitle: 'Exterior cleaning and property services across the Greater Toronto Area, booked online and done by vetted crews.' },
    { kind: 'points', title: 'The problem', points: [
      'Booking a window, gutter or driveway job still means phone tag, vague prices and no idea when the crew will arrive.',
      'Good local crews lose time chasing leads and invoices instead of working.',
      'Property managers need one supplier for several services, with proof the work was done.'
    ] },
    { kind: 'points', title: 'Our answer', points: [
      'One site to ask for a quote on any service, with a reply within one business day.',
      'A customer account to follow each job step by step, see before and after photos and pay online.',
      'A crew portal: jobs, photos, time and earnings, with payouts by Interac e-Transfer.'
    ] },
    { kind: 'points', title: 'The product', points: [
      'Quote form and a private request page for every customer.',
      'Customer account: request a job, follow it, pay the invoice, see the history.',
      'Crew portal: on the way, started and completed, each backed by a photo.',
      'Staff portal: leads, To-dos, alerts, visitors, prize games, and Admin pages for jobs, quotes, invoices, crews and money.'
    ] },
    { kind: 'figures', title: 'What we offer, where', figures: [
      { label: 'Services on the site', value: '7', source: 'src/lib/services.ts' },
      { label: 'City pages in the Greater Toronto Area', value: '10', source: 'src/lib/locations.ts' }
    ] },
    { kind: 'points', title: 'How it makes money', points: [
      'Customers pay for each job, from a quote.',
      'Crew companies are paid out per job, less a platform fee.',
      'Crews may take a paid plan for lower fees and priority leads.',
      'Prices per service: to confirm (set per quote and in the services catalogue).'
    ] },
    { kind: 'figures', title: 'Platform fee', figures: [
      { label: 'Default platform fee per crew company', value: '7%', source: 'db/migrations/0008_legacy_portal_tables.sql (platform_fee_pct default)' }
    ], note: 'A setting per crew company; an Admin can change it.' },
    { kind: 'text', title: 'The market', body: 'Homes and businesses across the Greater Toronto Area need windows, gutters, driveways, yards and snow handled every season, which brings customers back year after year. Market size: to confirm.' },
    { kind: 'points', title: 'Traction', points: [
      'Release 1: quote requests on the new platform, leads with follow-ups, visitors, prize games and the shared phone line.',
      'Release 1.1: Sales see their own leads, calls go out through the shared line.',
      'Customers, jobs and revenue to date: to confirm.'
    ], note: 'Sources: docs/releases/r1.md and r1-1.md.' },
    { kind: 'points', title: 'Team and operations', points: [
      'Staff roles: Admin, Sales, Dispatch and Finance, each with its own academy path.',
      'Work is done by independent crew companies through the crew portal.',
      'Two-step sign-in for every staff member and an audit log of every sensitive change.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'R2: quotes to booked jobs, payments and the client portal.',
      'R2b: iOS and Android apps.',
      'R3: crews, scheduling and field work.',
      'R4: invoices, statements, pay and partners.',
      'R5: growth: AI, marketing and sales depth. R6: crew hiring, training and pay.'
    ], note: 'Source: docs/handoff/BUILD_PLAN.md, Releases at a glance.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm with the owner. Funds would go to signing more crew companies, marketing in each city we serve, and the releases above.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
