import type { Metadata } from 'next';
import { LegalPage } from '@/features/legal/LegalPage';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.terms);
export default function Page() { return <LegalPage slug="terms" path="/terms" label="Terms of use" />; }
