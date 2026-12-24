import { QUOTE_SERVICES } from '@/lib/quote-options';

// The words of the public pages, in one place. The website's components and the native app's page builders both read
// them, so a change to a sentence lands on the site and in the app together. Pure data: no JSX, no server code.

export const HERO = {
  chip: 'Serving the GTA Since 2018',
  titleLead: 'Exterior Property Services You Can',
  titleAccent: 'Count On',
  lead: 'Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, and snow removal for homes and businesses across Toronto and the GTA.',
  points: ['Insured crews', 'Homes and businesses', 'Across the GTA'],
  estimate: 'Get a Free Estimate',
  services: 'View Our Services',
  washImage: '/images/pressure-washing.jpg',
  washAlt: 'A crew member pressure washing a driveway: grimy on the left, clean on the right',
  washHint: 'Drag to wash it clean',
  washLabel: 'Wash the driveway: drag to compare before and after'
} as const;

export const TRUST = ['Insured Crews', 'Residential & Commercial', 'Serving GTA Since 2018'] as const;

export const SERVICES_HEAD = { title: 'Our Services', lead: 'Professional exterior property care for homes and businesses', more: 'Learn More', cta: 'Need multiple services? We can handle it all in one visit.' } as const;

export const WHY = {
  title: 'Why CleanGuys',
  items: [
    { id: 'insured', title: 'Insured Crews', description: 'Every crew company shows us proof of liability insurance and its WSIB papers before it takes a job' },
    { id: 'since', title: 'Serving GTA Since 2018', description: 'Homes and businesses across Toronto and the cities around it' },
    { id: 'both', title: 'Residential & Commercial', description: 'From single homes to multi-location businesses' },
    { id: 'reliable', title: 'Clear Scheduling', description: 'You choose the day, and we email you the crew and the arrival window' }
  ]
} as const;

export const ABOUT = {
  title: 'About CleanGuys',
  image: '/images/team-work.jpg',
  imageAlt: 'CleanGuys team at work',
  p1: 'CleanGuys was founded in 2018 with one goal: deliver reliable exterior property services that Toronto homeowners and businesses can count on.',
  p2: 'Today one request covers the whole outside of a property. We price the work in writing, book the day and send an insured crew to do it.',
  more: [
    'Every job has photos from before and after, so you can see what was done even if you were out. If something is not right, tell us and we sort it out.',
    'From small residential projects to large commercial contracts, you deal with one team for the quote, the booking and the invoice.'
  ],
  p3: "We handle everything outside: windows, gutters, driveways, pressure washing, landscaping, and snow removal, so you don't have to.",
  stats: [
    { value: '2018', label: 'Founded' },
    { value: String(QUOTE_SERVICES.length), label: 'Outdoor Services' },
    { value: '1', label: 'Business Day to a Quote' }
  ]
} as const;

export const VALUES = {
  title: 'Our Values',
  items: [
    { title: 'Quality First', body: 'Every service has a checklist the crew works through, with photos before and after, whatever the size of the job.' },
    { title: 'Honest Communication', body: 'Clear pricing, realistic timelines, and straightforward service. We say what we mean and do what we say.' },
    { title: 'Customer Focused', body: "Your satisfaction drives everything we do. We're not happy until you're happy with the results." }
  ]
} as const;

export const COMMERCIAL = {
  title: 'Commercial Property Services',
  image: '/images/commercial-building.jpg',
  imageAlt: 'Commercial building exterior maintained by CleanGuys',
  lead: 'CleanGuys serves commercial clients across the GTA, including restaurants, retail locations, office buildings, and multi-unit properties. You get one written quote, a visit time that suits your customers and an invoice your office can use.',
  more: "We understand that commercial properties have unique needs. That's why we offer flexible scheduling, clear invoices, and one contact for all your locations.",
  servicesTitle: 'Services for Commercial:',
  services: ['Window Cleaning', 'Pressure Washing', 'Gutter Cleaning', 'Snow Removal', 'Landscaping', 'Junk Removal'],
  cta: 'Request a Commercial Quote',
  clientsTitle: 'Properties We Quote For',
  clients: ['Restaurants', 'Retail stores', 'Plazas', 'Offices', 'Condo boards', 'Property managers', 'Apartment buildings', 'Warehouses'],
  whyTitle: 'Why Businesses Choose CleanGuys',
  why: [
    { title: 'Consistent Quality', body: 'Crews follow a written checklist for each service and take photos before and after, so every visit is done the same way.' },
    { title: 'Flexible Scheduling', body: 'We work around your business hours to minimize disruption. Early mornings, evenings, or weekends. We accommodate your schedule.' },
    { title: 'Clear Invoicing', body: 'Each invoice lists the work line by line. Pay online by card, by e-transfer or by cheque.' },
    { title: 'Multi-Location Service', body: 'Managing multiple properties? We can service all your locations throughout the GTA. Put every address on one request and we plan the visits together.' },
    { title: 'Insured Crews', body: 'Crew companies must keep liability insurance and WSIB papers up to date. When a document expires, they get no new jobs until it is renewed.' },
    { title: 'Seasonal Contracts', body: 'Arrange the whole season in one quote. It suits snow removal and regular upkeep.' }
  ]
} as const;

export const REVIEWS = {
  title: 'What Clients Say',
  lead: 'See what homeowners and businesses across the GTA say about our work, in their own words, on the review sites they chose.',
  googleLabel: 'Read our reviews on Google',
  googleDefault: 'https://share.google/MNoKjlMScrmjVYKdS',
  homestarsLabel: 'Read our reviews on HomeStars',
  homestarsDefault: 'https://www.homestars.com/profile/2919076-the-clean-guys'
} as const;

export const AREAS = { title: 'Proudly Serving Toronto and the GTA', note: "Don't see your area? Call us. We likely cover it." } as const;

/** The headings of the city pages; the words under them are in src/lib/seo/city-copy.ts. */
export const CITY = {
  homes: (c: string) => `The homes of ${c}`, services: (c: string) => `What to know before you book in ${c}`, season: (c: string) => `The outdoor year in ${c}`,
  rules: (c: string) => `Local rules in ${c}`, hoods: (c: string) => `Neighbourhoods we serve in ${c}`, nearby: 'Nearby places'
} as const;

export const QUOTE = {
  title: 'Get Your Free Estimate',
  lead: 'Fill out the form and we will get back to you within 1 business day.',
  callTitle: 'Prefer to Call?',
  callBody: 'We are happy to help. Give us a call and we will talk through your project.',
  whatsapp: 'WhatsApp Us',
  privacy: 'We use your details to prepare your quote. See our privacy policy.',
  offers: 'Email me seasonal reminders and offers from CleanGuys. You can unsubscribe at any time.',
  contactHint: 'Give us a phone number, an email address, or both.'
} as const;

export const HOW = {
  title: 'How CleanGuys works',
  intro: 'Five steps from first question to a finished job. The first one is free.',
  steps: [
    { title: 'Ask for a free estimate', who: 'You', body: 'Choose the service, tell us about the property and send the form. It takes a few minutes and costs nothing. You get an email with your request number and a private link to follow it.' },
    { title: 'Get a written quote', who: 'CleanGuys', body: 'We reply within one business day with a written quote: the work, the price, the tax and the dates we can do. A quote request creates no obligation.' },
    { title: 'Pick a date and book', who: 'You', body: 'Open the quote from the email, pick a date, sign the service agreement online and, on larger jobs, pay the deposit by card. You are booked and we email you the crew and the arrival window.' },
    { title: 'The crew does the work', who: 'Crew', body: 'The crew arrives in the window, takes photos before and after, and reports anything unexpected. You can follow the job and see the photos in your account.' },
    { title: 'Pay and leave a review', who: 'You', body: 'The invoice arrives by email with a link to pay by card. E-transfer and cheque work too. You can add a tip for the crew and rate the job.' }
  ]
} as const;

export const FAQ_PAGE = { title: 'Questions and answers', intro: 'The questions clients ask us most, answered plainly.' } as const;

export const CONTACT = {
  title: 'Contact CleanGuys',
  intro: 'Call, text or email us, or send a message here. We reply to every message within one business day.',
  reach: 'Reach us',
  send: 'Send a message',
  quoteHint: 'Want a price? The quote request form gets you an estimate fastest.'
} as const;

export const CAREERS = {
  title: 'Careers at CleanGuys',
  intro: 'Join the team that keeps GTA homes and businesses looking their best. Applications are handled by Almash, our parent company.'
} as const;

export const EMPTY_BLOG = { lead: 'Our first guides are being written. Until then, here is when to book each service.', calendar: 'The year at a glance', services: 'What each service includes' } as const;
export const BLOG_PAGE = {
  title: 'Property care tips',
  intro: 'Guides and seasonal advice for looking after the outside of your home or business in the GTA.',
  empty: 'New guides are on the way. In the meantime, see our exterior property services or read the questions and answers.'
} as const;

export const LINK_EXPIRED = {
  title: 'This link has expired',
  lead: 'For your safety, links in our emails work for a limited time. Nothing is wrong with your account or your job.'
} as const;

export const UNSUBSCRIBE = {
  doneTitle: 'You are unsubscribed',
  failTitle: 'That link did not work',
  done: 'You will get no more marketing email from CleanGuys. Messages about a quote or a booked job still reach you.',
  fail: 'The unsubscribe link is not valid any more. Reply to any CleanGuys email with the word unsubscribe and we will take you off the list.'
} as const;

export const SUB = {
  title: 'Become a CleanGuys subcontractor',
  intro: "Grow your crew's work without chasing clients. We bring the jobs and handle quotes, booking and payment; you do the work and get paid.",
  howTitle: 'How it works',
  steps: [
    ['Apply', 'Tell us your company, your services and the areas you cover. It takes three minutes.'],
    ['Get approved', 'Our dispatch team reviews every application, usually within two business days, and emails you the answer.'],
    ['Set up your account', 'Add your business details, upload your liability insurance and WSIB proof, set up your payout account and sign the subcontractor agreement online.'],
    ['Take the jobs you want', 'Job offers for your services in your areas reach you by email and in the portal, with the date, the area and your payout. Accept the ones that fit your week.'],
    ['Do the work, get paid', 'Follow the job checklist, add before and after photos, mark the job done. Your payout is approved and sent to your bank.']
  ] as ReadonlyArray<readonly [string, string]>,
  whyTitle: 'What you get',
  why: [
    ['Jobs near you', 'Offers match your services and the cities you pick, so you are not driving across the GTA for one job.'],
    ['The payout before you say yes', 'Every offer shows what you earn. No bidding against other crews, no unpaid quoting visits.'],
    ['Paid to your bank', 'We collect from the client. Approved payouts go straight to your bank account.'],
    ['Your own booking site', 'Turn on a site in your own name and colours, set your prices, and take bookings from your own clients with payments and emails handled.']
  ] as ReadonlyArray<readonly [string, string]>,
  qaTitle: 'Questions crews ask',
  qa: [
    { question: 'Who can apply?', answer: 'Registered businesses and sole proprietors who do exterior property work in Toronto and the GTA: window and gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, junk removal and seasonal yard work.' },
    { question: 'What do I need to start?', answer: 'Commercial general liability insurance, a WSIB clearance certificate (or a WSIB exemption where the law allows it), a bank account for payouts, and a phone to run jobs from the portal.' },
    { question: 'How do I get paid?', answer: 'Each offer shows your payout before you accept. When the job is done and checked, the payout is approved and sent to your bank through our payment provider a few days later. You never chase a client for money.' },
    { question: 'Do I have to take every job?', answer: 'No. You choose which offers to accept. Some offers go to several companies and the first to accept takes the job; others are offered to your company only.' },
    { question: 'Can I take bookings under my own name?', answer: 'Yes. Active subcontractors can turn on their own branded booking site, with their name, logo, colours and a free address that is yours at once. A domain of your own is an optional monthly add-on. Clients book you directly at your prices, and you pay a platform fee only on the jobs booked there.' },
    { question: 'Who talks to the client?', answer: "We handle quotes, booking, payment and reminders. On the job day you see the client's first name, the address and the job details, and you can call the client from the portal." }
  ],
  applyTitle: 'Apply now',
  signedUp: 'Already approved?',
  signIn: 'Sign in to the subcontractor portal',
  client: 'Looking for exterior work done at your own property instead?'
} as const;

export const FOOTER_LINKS = [
  { href: '/', label: 'Home' }, { href: '/services', label: 'Services' }, { href: '/commercial', label: 'Commercial' }, { href: '/about', label: 'About' },
  { href: '/quote', label: 'Get a Quote' }, { href: '/blog', label: 'Blog' }, { href: '/faq', label: 'FAQ' }, { href: '/guide', label: 'Client guide' },
  { href: '/contact', label: 'Contact' }, { href: '/careers', label: 'Careers' }, { href: '/become-a-subcontractor', label: 'Become a subcontractor' }
] as const;
