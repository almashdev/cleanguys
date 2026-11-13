import type { Metadata } from 'next';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { applyUrl, openRoles } from '@/server/careers';
import { facts } from '@/server/facts';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.careers);

export default async function Careers() {
  const [{ roles, reachable }, f] = await Promise.all([openRoles(), facts()]);
  return (
    <PageShell title="Careers at CleanGuys" intro="Join the team that keeps GTA homes and businesses looking their best. Applications are handled by Almash, our parent company." trail={[['Careers']]} path="/careers">
      {roles.length === 0 ? (
        <div className="rounded-xl border border-border p-8">
          <h2 className="font-heading text-2xl font-bold text-foreground">{reachable ? 'No open roles today' : 'Open roles are loading'}</h2>
          <p className="mt-3 text-lg text-muted-foreground">{reachable ? 'New roles are posted here as they open.' : 'The list of open roles could not be read just now.'} See every open role on the <a className="text-primary underline" href={f.careers_apply_url}>Almash careers page</a>.</p>
        </div>
      ) : (
        <ul className="space-y-6">
          {roles.map((r) => (
            <li key={r.slug} className="rounded-xl border border-border p-8">
              <h2 className="font-heading text-2xl font-bold text-foreground">{r.title}</h2>
              <p className="mt-1 text-base text-muted-foreground">{[r.workMode, r.employment, r.hours].filter(Boolean).join(' · ')}</p>
              {r.summary ? <p className="mt-4 text-lg text-foreground">{r.summary}</p> : null}
              {r.duties.length ? <ul className="mt-4 list-disc space-y-1 pl-6 text-lg text-muted-foreground">{r.duties.slice(0, 6).map((d) => <li key={d}>{d}</li>)}</ul> : null}
              <a href={applyUrl(f.careers_apply_url, r.slug)} className="mt-6 inline-flex min-h-12 items-center rounded-md bg-primary px-6 text-lg font-semibold text-primary-foreground">Apply for {r.title}</a>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
