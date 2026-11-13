import type { Metadata } from 'next';
import { LegalPage } from '@/features/legal/LegalPage';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.privacy);
export default function Page() { return <LegalPage slug="privacy" path="/privacy" label="Privacy policy" />; }
