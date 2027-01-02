import type { Metadata } from 'next';
import { AllServices } from '@/features/seo/AllServices';
import Link from 'next/link';
import { faq } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { PageShell } from '@/components/page-shell';
import { CARE_FAQ, HOME_FAQ, MORE_FAQ } from '@/lib/faq';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { FAQ_PAGE } from '@/features/site-pages/copy';

export const metadata: Metadata = pageMeta(SITE, PAGES.faq);

export default function Faq() {
  const items = [...HOME_FAQ, ...CARE_FAQ, ...MORE_FAQ];
  return (
    <PageShell title={FAQ_PAGE.title} intro={FAQ_PAGE.intro} trail={[['FAQ']]} path="/faq">
      <dl className="space-y-8">
        {items.map((q) => (
          <div key={q.question}>
            <dt><h2 className="font-heading text-2xl font-bold text-foreground">{q.question}</h2></dt>
            <dd className="mt-2 text-lg leading-relaxed text-muted-foreground">{q.answer}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-12 text-lg">See who does what, and what moves the price, in our <Link href="/answers" className="text-primary underline">answers before you book</Link>. Still have a question? <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link> or <Link href="/quote" className="text-primary underline">ask for a free estimate</Link>.</p>
      <AllServices />
      <JsonLd nodes={[faq(items)]} />
    </PageShell>
  );
}
