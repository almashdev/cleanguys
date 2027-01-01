import type { Item } from '@almash/kit/search';
import { CARE_FAQ, HOME_FAQ, MORE_FAQ } from '@/lib/faq';
import { PAGES } from '@/lib/pages';
import { QUOTE_SERVICES } from '@/lib/quote-options';

// What on-site search finds: public pages, services, sign-in doors and FAQ answers. Built from the same lists the pages use.
export const GROUPS = { pages: 'Pages', services: 'Services', help: 'Questions', portals: 'Sign in' } as const;
const PUBLIC_PAGES: Array<keyof typeof PAGES> = ['home', 'services', 'commercial', 'about', 'quote', 'contact', 'faq', 'answers', 'howItWorks', 'cancellation', 'guide', 'blog', 'subcontract', 'careers', 'privacy', 'terms'];

/** A line of at most 90 letters, cut between two words. */
const short = (s: string) => (s.length <= 90 ? s : `${s.slice(0, 88).replace(/[\s,.;:]+\S*$/, '')}...`);

export function searchItems(): Item[] {
  return [
    ...PUBLIC_PAGES.map((k): Item => ({ t: PAGES[k].label, s: short(PAGES[k].description), h: PAGES[k].path, g: 'pages' })),
    ...QUOTE_SERVICES.map((s): Item => ({ t: s.name, s: `${s.name} for homes and businesses in the GTA`, h: `/services/${s.slug}`, g: 'services', w: 'price estimate cost quote' })),
    ...[...HOME_FAQ, ...CARE_FAQ, ...MORE_FAQ].map((f): Item => ({ t: f.question, s: short(f.answer), h: '/faq', g: 'help' })),
    { t: 'Client account', s: 'See your quotes, jobs, photos and invoices', h: '/sign-in', g: 'portals', w: 'login log in client' },
    { t: 'Subcontractor portal', s: 'Jobs, earnings and documents for crews', h: '/subcontractor', g: 'portals', w: 'login log in crew' },
    { t: 'Staff sign-in', s: 'Team members sign in through the Almash hub', h: '/staff', g: 'portals', w: 'login log in team' }
  ];
}
