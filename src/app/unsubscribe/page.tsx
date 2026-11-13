import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMeta(SITE, { title: 'Unsubscribe from CleanGuys email', description: 'Stop marketing email from CleanGuys. Messages about a quote or a booked job still reach you.', path: '/unsubscribe', noindex: true });

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const ok = (await searchParams).done === '1';
  return (
    <PageShell title={ok ? 'You are unsubscribed' : 'That link did not work'} trail={[['Unsubscribe']]} path="/unsubscribe">
      <p className="text-lg text-foreground">{ok ? 'You will get no more marketing email from CleanGuys. Messages about a quote or a booked job still reach you.' : 'The unsubscribe link is not valid any more. Reply to any CleanGuys email with the word unsubscribe and we will take you off the list.'}</p>
      <p className="mt-6 text-lg"><Link href="/" className="text-primary underline">Back to the CleanGuys home page</Link></p>
    </PageShell>
  );
}
