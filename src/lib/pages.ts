// The fixed public pages: one place for each page's title and description, so the metadata, the sitemap, llms.txt and
// the unit test (unique, right length) all read the same list. Titles carry the brand suffix when rendered.
export interface StaticPage { path: string; title: string; description: string; label: string; inSitemap?: boolean }
export const PAGES = {
  home: { path: '/', label: 'Home', title: 'Exterior Property Services in Toronto and the GTA', description: 'Window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal and junk removal for homes and businesses across the GTA.' },
  services: { path: '/services', label: 'Services', title: 'Exterior Property Services for Homes and Business', description: 'Every CleanGuys service in one place: windows, gutters, pressure washing, driveway sealing, landscaping, snow removal and junk removal across the GTA.' },
  commercial: { path: '/commercial', label: 'Commercial', title: 'Commercial Exterior Property Services in the GTA', description: 'Exterior maintenance for businesses in Toronto and the GTA: windows, pressure washing, gutters, snow removal and landscaping on a schedule that suits you.' },
  about: { path: '/about', label: 'About', title: 'About CleanGuys, Serving the GTA Since 2018', description: 'CleanGuys has cared for the outside of homes and businesses across Toronto and the GTA since 2018. Meet the company and the values behind the work.' },
  quote: { path: '/quote', label: 'Get a quote', title: 'Get a Free Estimate for Your Property', description: 'Ask CleanGuys for a free estimate. Tell us the service, the property and your preferred date, and we reply with a quote within one business day.' },
  contact: { path: '/contact', label: 'Contact', title: 'Contact CleanGuys by Phone, Text or Email', description: 'Call, text or email CleanGuys, or send a message from this page. We answer Monday to Saturday and reply to every message within one business day.' },
  faq: { path: '/faq', label: 'FAQ', title: 'Questions and Answers About Our Services', description: 'Answers to common questions about CleanGuys: the areas we serve, how quotes work, insurance, scheduling, payment and what each visit includes.' },
  blog: { path: '/blog', label: 'Blog', title: 'Property Care Tips for GTA Homeowners', description: 'Guides and seasonal tips on exterior property care for Toronto and GTA homeowners: windows, gutters, pressure washing, driveways and winter prep.' },
  careers: { path: '/careers', label: 'Careers', title: 'Careers at CleanGuys: Open Roles in the GTA', description: 'See the roles open at CleanGuys today and apply in a few minutes. Crew, office and sales roles across Toronto and the Greater Toronto Area.' },
  privacy: { path: '/privacy', label: 'Privacy policy', title: 'Privacy Policy: How We Handle Your Details', description: 'What CleanGuys collects when you use this site or ask for a quote, why we collect it, who we share it with, how long we keep it and your choices.' },
  terms: { path: '/terms', label: 'Terms of use', title: 'Terms of Use for the CleanGuys Website', description: 'The terms for using the CleanGuys website and sending a quote request: what a request means, our service area, accurate details and site content.' }
} as const satisfies Record<string, StaticPage>;
export type PageKey = keyof typeof PAGES;
