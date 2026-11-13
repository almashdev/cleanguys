import type { Metadata } from 'next';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { CAREERS_HOME, openRoles } from '@/server/careers';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.careers);

export default async function Careers() {
  const { roles, reachable } = await openRoles();
  return (
    <PageShell title="Careers at CleanGuys" intro="Join the team that keeps GTA homes and businesses looking their best. Applications are handled by Almash, our parent company." trail={[['Careers']]} path="/careers">
      {roles.length === 0 ? (
        <div className="rounded-xl border border-border p-8">
          <h2 className="font-heading text-2xl font-bold text-foreground">{reachable ? 'No open roles today' : 'Open roles are on the Almash careers page'}</h2>
          <p className="mt-3 text-lg text-muted-foreground">{reachable ? 'New roles are posted here as they open.' : 'The list could not be read just now.'} See every open role on the <a className="text-primary underline" href={CAREERS_HOME}>Almash careers page</a>.</p>
        </div>
      ) : (
        <ul className="space-y-6">
          {roles.map((r) => (
            <li key={r.id} className="rounded-xl border border-border p-8">
              <h2 className="font-heading text-2xl font-bold text-foreground">{r.title}</h2>
              <p className="mt-1 text-base text-muted-foreground">{[r.type, r.location].filter(Boolean).join(' · ')}</p>
              {r.summary ? <p className="mt-4 text-lg text-foreground">{r.summary}</p> : null}
              <a href={r.applyUrl} className="mt-6 inline-flex min-h-12 items-center rounded-md bg-primary px-6 text-lg font-semibold text-primary-foreground">Apply for {r.title}</a>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
