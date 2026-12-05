'use client';
import { useRouter } from 'next/navigation';
import { SiteSearch } from '@almash/kit/search/widget';
import '@almash/kit/search/search.css';

const GROUPS = { pages: 'Pages', services: 'Services', help: 'Questions', portals: 'Sign in' };
/** The site search button in the header: opens a dialog, press / or Ctrl+K. */
export function NavSearch() {
  const router = useRouter();
  return <SiteSearch brand="CleanGuys" groups={GROUPS} navigate={(h) => router.push(h)} placeholder="A service, a page or a question" />;
}
