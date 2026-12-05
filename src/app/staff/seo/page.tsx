import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { gscConfig } from '@/integrations/search';
import { door } from '@/lib/db';
import { env } from '@/lib/env';
import { disconnectGsc } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { gridCounts } from '@/server/grid';

interface Seo { link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; inspected_last: number }
  vault: boolean
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }> }
const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };
const th = 'px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-700';
const td = 'px-2 py-2 align-top text-sm';

// SEO for staff: Search Console figures (read once a day by the site itself), index coverage and the pages worth writing again.
// Every role reads it; an Admin connects and disconnects Google.
export default async function SeoPage({ searchParams }: { searchParams: Promise<{ gsc?: string }> }) {
  const [me, q] = await Promise.all([requireStaff('/staff/seo'), searchParams]);
  const [s, grid] = await Promise.all([door<Seo>(me, 'staff_read', 'seo'), gridCounts().catch(() => null)]);
  const admin = me.role === 'admin';
  const keys = !!gscConfig(env.siteOrigin).keys;
  const connected = s.link.status === 'connected';
  return (
    <>
      <PageTitle title="SEO" sub="What Google shows of the site, read once a day, and the pages worth writing again." />
      {q.gsc === 'ok' && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-900">Google Search Console is connected. The first figures arrive within a day.</p>}
      {q.gsc && q.gsc !== 'ok' && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">{q.gsc === 'scope' ? 'Google did not get permission to read Search Console. Connect again and leave the Search Console box ticked.' : q.gsc === 'vault' ? 'The token could not be stored. The database vault is not available.' : 'Google did not finish the connection. Try again.'}</p>}
      <div className="space-y-5">
        <Card title="Google Search Console">
          {connected ? (
            <>
              <dl className="grid gap-4 sm:grid-cols-4">
                {[['Clicks', s.link.clicks.toLocaleString('en-CA')], ['Shown', s.link.impressions.toLocaleString('en-CA')], ['Click rate', pct(s.link.ctr)], ['Average position', pos(s.link.position)]].map(([k, v]) => <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-slate-700">{k}</dt><dd className="text-2xl font-extrabold text-slate-900">{v || '0'}</dd></div>)}
              </dl>
              <p className="mt-3 text-sm text-slate-700">{s.link.property ?? 'Property not picked yet'}, connected as {s.link.account_email ?? 'a Google account'}. {s.link.last_sync_at ? `Last read ${when(s.link.last_sync_at)}, for ${s.link.window_start} to ${s.link.window_end}.` : 'Not read yet: the first read happens within an hour.'} {s.link.sitemap_at ? `Sitemap sent ${when(s.link.sitemap_at)}.` : ''}</p>
              {s.link.last_error && <p className="mt-2 text-sm font-semibold text-red-800">{s.link.last_error}</p>}
              {admin && <div className="mt-3"><ActionForm action={disconnectGsc} label="Disconnect Google" tone="quiet" /></div>}
            </>
          ) : (
            <>
              <p className="text-sm text-slate-700">{s.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</p>
              {s.link.last_error && <p className="mt-2 text-sm font-semibold text-red-800">{s.link.last_error}</p>}
              {admin && keys && s.vault && <form action="/staff/seo/connect" method="post" className="mt-3"><button type="submit" className="min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Connect Google Search Console</button></form>}
              {admin && !keys && <p className="mt-2 text-sm text-slate-700">Owner step: add the Google client id and secret to the server. The Connect button appears here after that.</p>}
              {admin && keys && !s.vault && <p className="mt-2 text-sm text-slate-700">The database vault is not available here, so the token cannot be stored. It is available on the Almash server.</p>}
              {!admin && <p className="mt-2 text-sm text-slate-700">An Admin connects Google.</p>}
            </>)}
        </Card>
        {grid ? <Card title="Grid pages"><p className="text-sm">{grid.indexed.toLocaleString('en-CA')} grid pages are in the sitemaps. The address rules can serve {grid.total.toLocaleString('en-CA')} pages: {grid.terms} service names, {grid.properties} property types, every use case, in {grid.places.toLocaleString('en-CA')} places. Places outside the service area say coming soon and stay out of search.</p></Card> : null}
        <Card title="Index coverage">
          {Object.keys(s.coverage).length === 0 ? <Empty>No page inspected yet. A few pages are inspected each day once Google is connected.</Empty> : (
            <ul className="flex flex-wrap gap-3 text-sm">{Object.entries(s.coverage).map(([b, n]) => <li key={b} className="rounded-lg bg-slate-50 px-3 py-2"><span className="font-semibold">{n}</span> {BUCKET[b] ?? b}</li>)}</ul>)}
          {s.not_indexed.length > 0 && <table className="mt-4 w-full"><thead><tr><th className={th}>Page</th><th className={th}>Google says</th><th className={th}>Checked</th></tr></thead><tbody>{s.not_indexed.map((p) => <tr key={p.path}><td className={td}><Link href={p.path} className="underline">{p.path}</Link></td><td className={td}>{p.state}</td><td className={td}>{when(p.inspected_at)}</td></tr>)}</tbody></table>}
        </Card>
        <Card title="Top pages">
          {s.pages.length === 0 ? <Empty>No figures yet.</Empty> : <table className="w-full"><thead><tr><th className={th}>Page</th><th className={th}>Clicks</th><th className={th}>Shown</th><th className={th}>Click rate</th><th className={th}>Position</th></tr></thead><tbody>{s.pages.map((p) => <tr key={p.path}><td className={td}><Link href={p.path} className="underline">{p.path}</Link></td><td className={td}>{p.clicks}</td><td className={td}>{p.impressions}</td><td className={td}>{pct(p.ctr)}</td><td className={td}>{pos(p.position)}</td></tr>)}</tbody></table>}
        </Card>
        <Card title="Top searches">
          {s.queries.length === 0 ? <Empty>No figures yet.</Empty> : <table className="w-full"><thead><tr><th className={th}>Search</th><th className={th}>Page</th><th className={th}>Clicks</th><th className={th}>Shown</th><th className={th}>Position</th></tr></thead><tbody>{s.queries.map((p, i) => <tr key={i}><td className={td}>{p.query}</td><td className={td}>{p.page}</td><td className={td}>{p.clicks}</td><td className={td}>{p.impressions}</td><td className={td}>{pos(p.position)}</td></tr>)}</tbody></table>}
        </Card>
        <Card title="Pages worth writing again">
          {s.rewrite.length === 0 ? <Empty>None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.</Empty> : <table className="w-full"><thead><tr><th className={th}>Page</th><th className={th}>Why</th><th className={th}>Shown</th><th className={th}>Position</th><th className={th}>Searches</th></tr></thead><tbody>{s.rewrite.map((p) => <tr key={p.path}><td className={td}><Link href={p.path} className="underline">{p.path}</Link></td><td className={td}>{p.reason === 'position' ? 'Close to page one' : 'Shown, rarely clicked'}</td><td className={td}>{p.impressions}</td><td className={td}>{pos(p.position)}</td><td className={td}>{p.queries.map((x) => x.query).join(', ')}</td></tr>)}</tbody></table>}
        </Card>
      </div>
    </>
  );
}
