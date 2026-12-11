import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/page-shell';
import { CANCEL, cancelItems } from '@/features/site-pages/policy';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { policy } from '@/server/cancel-policy';

export const metadata: Metadata = pageMeta(SITE, PAGES.cancellation);
export const revalidate = 300;

// From CarmaCars /cancellation-policy. The numbers are read from the settings the database applies when a job is
// cancelled or moved (0032, 0033, 0044), so this page never disagrees with a client's refund. The words are built in
// features/site-pages/policy.ts, which the native app reads too.
export default async function Cancellation() {
  const items = cancelItems(await policy());
  return (
    <PageShell title={CANCEL.title} intro={CANCEL.intro} trail={[['Cancellation policy']]} path="/cancellation-policy">
      <dl className="space-y-8">
        {items.map(([q, a]) => (<div key={q}><dt><h2 className="font-heading text-2xl font-bold text-foreground">{q}</h2></dt><dd className="mt-2 text-lg leading-relaxed text-muted-foreground">{a}</dd></div>))}
      </dl>
      <p className="mt-12 text-lg">The service agreement you sign shows the same terms. Questions? <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link> or read <Link href="/how-it-works" className="text-primary underline">how it works</Link>.</p>
    </PageShell>
  );
}
