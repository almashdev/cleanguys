import '@almash/kit/learn/learn.css';
import { notFound } from 'next/navigation';
import { PageTitle } from '@/features/staff/ui';
import { learn } from '@/features/learn/server';

// The subcontractor guide (docs/guides/src/fleet.md), inside the portal.
export default async function SubGuide() {
  const g = await learn.publicGuide('fleet').catch(() => null);
  if (!g) notFound();
  return (
    <>
      <PageTitle title={g.title} sub={g.blurb || undefined} />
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
    </>
  );
}
