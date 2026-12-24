import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn). Every figure names its source in this repository; values the repository does
// not hold are written as "to confirm". Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: 'CleanGuys',
  title: 'CleanGuys: investor deck',
  asOf: '2026-12-25',
  slides: [
    { kind: 'title', title: 'CleanGuys', subtitle: 'Exterior cleaning and property services across the Greater Toronto Area, booked online and done by vetted crews.' },
    { kind: 'points', title: 'The problem', points: [
      'Booking a window, gutter or driveway job still means phone tag, vague prices and no idea when the crew will arrive.',
      'Good local crews lose time chasing leads and invoices instead of working.',
      'Property managers need one supplier for several services, with proof the work was done.'
    ] },
    { kind: 'points', title: 'Our answer', points: [
      'One form to ask for several services at once, with photos and a few answers, and a reply within one business day.',
      'A customer account to follow each job step by step, see before and after photos and pay online.',
      'A crew portal: job offers, the day on one screen, photos, time and earnings, with payouts to the bank once approved.'
    ] },
    { kind: 'points', title: 'The product, built', points: [
      'Clients: one quote form for several services, a quote to sign online, the job step by step, documents, tips, ratings, a promise to put it right and a friend link.',
      'Crew companies: online application and agreement, first-come job offers, a calendar, photos, clock, earnings, and a booking site in their own name.',
      'Staff: leads, quotes, the schedule with who is free, weather warnings, payments, payouts, accounting, disputes, a live visitor map and a guide and academy for each role.',
      'An agent for each staff role that prepares work and never moves money. Each one is off until an Admin turns it on.',
      'An iPhone, iPad and Android app for clients, crews and staff, with a widget and a live job card on the Lock Screen: built, not in the stores yet.'
    ], note: 'Sources: docs/releases/r1.md to r4-3.md, docs/changes/0099_role_agents.md, apps/cleanguys-native.' },
    { kind: 'figures', title: 'What we offer, where', figures: [
      { label: 'Services on the site', value: '9', source: 'src/lib/services.ts' },
      { label: 'City pages in the Greater Toronto Area', value: '10', source: 'src/lib/locations.ts' }
    ] },
    { kind: 'points', title: 'How it makes money', points: [
      'Customers pay for each job, from a quote.',
      'Crew companies are paid per job; CleanGuys keeps a margin on its own jobs and a platform fee on jobs from their own sites.',
      'Crew companies can run their own booking site: free, or Pro by the month with their own domain.',
      'Prices per service: to confirm (set per quote and in the services catalogue).'
    ] },
    { kind: 'figures', title: 'Fees and plans', figures: [
      { label: 'Kept on a CleanGuys job, before tax, by default', value: '30%', source: 'db/migrations/0037_subcontractors.sql (sub_margin_pct)' },
      { label: 'Platform fee on a crew company\'s own booking site, by default', value: '10%', source: 'db/migrations/0038_partner_sites.sql (wl_platform_fee_pct)' },
      { label: 'Pro plan for a crew company\'s own site', value: 'CA$15 a month', source: 'docs/changes/0131_plans.md' }
    ], note: 'All three are settings an Admin can change.' },
    { kind: 'text', title: 'The market', body: 'Homes and businesses across the Greater Toronto Area need windows, gutters, driveways, yards and snow handled every season, which brings customers back year after year. Market size: to confirm.' },
    { kind: 'points', title: 'Traction', points: [
      'Releases 1 to 4 are built: quotes and booked jobs, the client portal, crews and scheduling, invoices, payouts, accounting and partners.',
      'Release 4.3: one menu for every portal, a new quote form, gift cards, referral partners, crew plans and an app laid out for iPhone Duo, iPhone and iPad.',
      'Clients, jobs and revenue to date: to confirm.'
    ], note: 'Sources: docs/releases/r1.md to r4-3.md.' },
    { kind: 'points', title: 'Team and operations', points: [
      'Staff roles: Admin, Sales, Dispatch and Finance, each with its own academy path.',
      'Work is done by independent crew companies through the crew portal.',
      'Two-step sign-in for every staff member and an audit log of every sensitive change.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'Next: the apps in the App Store and Google Play, and price ranges on the quote form once rates are set.',
      'Then: gift cards, seasonal reminders and the staff agents, switched on one at a time.',
      'Crew growth: more companies for each service and city, and more crew companies on their own booking sites.',
      'Clients who come back: friend links, referral partners and repeat visits through the seasons.',
      'R6: hiring, training and pay for crews. R7: hardening and a full security audit.'
    ], note: 'Sources: docs/handoff/BUILD_PLAN.md, Releases at a glance, and docs/releases/r4-3.md.' },
    { kind: 'text', title: 'The ask', body: 'Amount, terms and use of funds: to confirm with the owner. Funds would go to signing more crew companies, marketing in each city we serve, and the roadmap above.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
