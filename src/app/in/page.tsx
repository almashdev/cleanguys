import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import { PageShell } from '@/components/page-shell';
import { linkSection, VizBoard } from '@/features/seo/board';
import { allServicesSection, placesContent } from '@/features/site-pages/seo';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { catalogue } from '@/server/facts';

export const dynamic = 'force-dynamic';
export const generateMetadata = (): Metadata => pageMeta(SITE, { title: 'Where CleanGuys Works', description: 'CleanGuys cleans and maintains the outside of homes and businesses across the Greater Toronto Area. Pick a place to see the services there.', path: '/in' });
export default async function Places() {
  const p = placesContent((await catalogue().catch(() => null))?.areas ?? []);
  return (
    <PageShell title={p.title} intro={p.lead} trail={[['Places']]} path="/in">
      <ul className="grid gap-4 sm:grid-cols-2">
        {p.cities.map((c) => (
          <li key={c.href}><Link href={c.href} className="group flex h-full items-center gap-4 rounded-xl border border-border p-5 hover:border-primary">
            <span className="min-w-0 grow"><span className="block font-heading text-2xl font-semibold text-foreground group-hover:text-primary">{c.name}</span><span className="mt-1 block text-base text-muted-foreground">{c.note}</span></span>
            <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
          </Link></li>
        ))}
      </ul>
      <div className="mt-10"><VizBoard sections={[...(p.more.length ? [linkSection('more', p.moreTitle, p.more)] : []), { ...linkSection('beyond', p.beyondTitle, p.beyondLinks), paras: [p.beyond] }, allServicesSection()]} /></div>
    </PageShell>
  );
}
