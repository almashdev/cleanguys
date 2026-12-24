import '@almash/kit/learn/learn.css';
import { Empty, PageTitle } from '@/features/staff/ui';
import { learn } from '@/features/learn/server';

export const dynamic = 'force-dynamic';

// From CarmaCars /account/guide: the client guide inside the account, so a client never leaves the portal to read it.
export default async function AccountGuide() {
  const g = await learn.publicGuide('customer').catch(() => null);
  if (!g) return <><PageTitle title="Guide" /><Empty>The guide is not available right now. Try again in a minute.</Empty></>;
  return (
    <div className="lr space-y-4">
      <PageTitle title={g.title} sub={g.blurb || undefined} />
      {g.sections.map((s) => (
        <section key={s.slug} id={s.slug} className="lr-card lr-guide">
          <h2 className="lr-h2">{s.title}</h2>
          {s.blurb ? <p className="lr-muted">{s.blurb}</p> : null}
          {/* the HTML is made by the kit's guide Markdown, which escapes everything the author typed */}
          <div className="gd [&_.gd-table]:[overflow-wrap:normal]" dangerouslySetInnerHTML={{ __html: s.html }} />
        </section>
      ))}
    </div>
  );
}
