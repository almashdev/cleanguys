// REQ-083: the public menu, built by the kit's SiteMenu. Customer side only: never link the cleaner pages (REQ-082).
import type { MenuItem } from '@almash/kit/site-menu';

export const MENU: MenuItem[] = [
  { label: 'Services', href: '/services', hint: 'What we clean and maintain' },
  { label: 'Commercial', href: '/commercial', hint: 'Businesses and property managers' },
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Where we work', href: '/in', hint: 'Every city and neighbourhood we serve' },
  { label: 'Learn', href: '/guide', allLabel: 'Client guide', children: [
    { label: 'Client guide', href: '/guide' }, { label: 'Blog', href: '/blog' }, { label: 'FAQ', href: '/faq' }, { label: 'About', href: '/about' },
  ] },
  { label: 'Contact', href: '/contact' },
];

export const SUPPLY_SIDE = [/subcontract/i, /careers/i, /cleaner/i, /sign-in/i, /fleet/i];
