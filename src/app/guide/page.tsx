import '@almash/kit/learn/learn.css';
import { AllServices } from '@/features/seo/AllServices';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/page-shell';
import { learn } from '@/features/learn/server';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.guide);

export default async function Guide() {
  const g = await learn.publicGuide('customer').catch(() => null);
  if (!g) notFound();
  return (
    <PageShell title={g.title} intro={g.blurb || undefined} trail={[['Client guide']]} path="/guide">
      <div className="lr">
        <nav className="lr-toc" aria-label="Contents"><h2 className="lr-h3">Contents</h2><ol>{g.sections.map((s) => <li key={s.slug}><a href={`#${s.slug}`}>{s.title}</a></li>)}</ol></nav>
        {g.sections.map((s) => (
          <section key={s.slug} id={s.slug} className="lr-card lr-guide">
            <h2 className="lr-h2">{s.title}</h2>
            {s.blurb ? <p className="lr-muted">{s.blurb}</p> : null}
            {/* the HTML is made by the kit's guide Markdown, which escapes everything the author typed */}
            <div className="gd" dangerouslySetInnerHTML={{ __html: s.html }} />
          </section>
        ))}
      </div>
      <AllServices />
    </PageShell>
  );
}
