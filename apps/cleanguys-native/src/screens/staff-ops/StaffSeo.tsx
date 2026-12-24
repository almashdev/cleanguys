import { View } from 'react-native';
import { Card, Note, P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import type { Seo } from '../../api/staff-ops';
import { Page, Section, Tiles, useMe, when } from '../staff/parts';
import { OpsForm, useOps } from './parts';

// The site's /staff/seo: what Google shows of the site (read once a day), index coverage and the pages worth writing
// again. Every role reads it; an Admin disconnects Google. Connecting Google needs Google's own sign-in page, which
// opens only in the website's browser session, so the connect button stays on the site.
const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
const num = (n: number) => n.toLocaleString('en-CA');
export function StaffSeo() {
  const me = useMe(); const r = useOps<Seo, Record<string, string>>('seo', {}, 0); const s = r.data;
  const admin = me?.role === 'admin'; const bucket = (r.copy as unknown as { buckets?: Record<string, string> }).buckets ?? {};
  return (
    <Page title={r.copy.title ?? 'SEO'} sub={r.copy.sub} loading={r.loading} error={r.error} reload={r.reload}>
      {s ? <>
        <Section title="Google Search Console">
          {s.link.status === 'connected' ? <>
            <Tiles items={[{ label: 'Clicks', value: num(s.link.clicks) }, { label: 'Shown', value: num(s.link.impressions) }, { label: 'Click rate', value: pct(s.link.ctr) || '0' }, { label: 'Average position', value: pos(s.link.position) || '0' }]} />
            <P quiet>{`${s.link.property ?? 'Property not picked yet'}, connected as ${s.link.account_email ?? 'a Google account'}. ${s.link.last_sync_at ? `Last read ${when(s.link.last_sync_at)}, for ${s.link.window_start} to ${s.link.window_end}.` : 'Not read yet: the first read happens within an hour.'} ${s.link.sitemap_at ? `Sitemap sent ${when(s.link.sitemap_at)}.` : ''}`}</P>
            {s.link.last_error ? <Note kind="bad">{s.link.last_error}</Note> : null}
            {admin ? <OpsForm name="disconnectGsc" label="Disconnect Google" kind="quiet" onDone={() => r.reload()} /> : null}
          </> : <>
            <P quiet>{s.link.status === 'error' ? r.copy.errorHelp : r.copy.notConnected}</P>
            {s.link.last_error ? <Note kind="bad">{s.link.last_error}</Note> : null}
            {admin && s.keys && s.vault ? <P quiet>Connect Google Search Console from the staff portal on the website, once. The figures then show here.</P> : null}
            {admin && !s.keys ? <P quiet>{r.copy.needsKeys}</P> : null}
            {admin && s.keys && !s.vault ? <P quiet>{r.copy.needsVault}</P> : null}
            {!admin ? <P quiet>{r.copy.needsAdmin}</P> : null}
          </>}
        </Section>
        {s.grid ? <Section title="Grid pages" i={1}><P>{`${num(s.grid.indexed)} grid pages are in the sitemaps. The address rules can serve ${num(s.grid.total)} pages: ${s.grid.terms} service names, ${s.grid.properties} property types, every use case, in ${num(s.grid.places)} places. Places outside the service area say coming soon and stay out of search.`}</P></Section> : null}
        <Section title="Index coverage" i={2}>
          {Object.keys(s.coverage).length === 0 ? <Empty title={r.copy.coverageEmpty ?? ''} /> : (
            <View style={{ gap: space.s }}>{Object.entries(s.coverage).map(([b, n]) => <Card key={b}><P>{`${n} ${bucket[b] ?? b}`}</P></Card>)}</View>)}
          {s.not_indexed.map((p) => <Row key={p.path} title={p.path} detail={`${p.state} · checked ${when(p.inspected_at)}`} />)}
        </Section>
        <Section title="Top pages" i={3}>
          {s.pages.length === 0 ? <Empty title={r.copy.noFigures ?? ''} /> : s.pages.map((p) => <Row key={p.path} title={p.path} detail={`${p.clicks} clicks · ${p.impressions} shown · ${pct(p.ctr)} click rate · position ${pos(p.position)}`} />)}
        </Section>
        <Section title="Top searches" i={4}>
          {s.queries.length === 0 ? <Empty title={r.copy.noFigures ?? ''} /> : s.queries.map((p, i) => <Row key={i} title={p.query} detail={`${p.page} · ${p.clicks} clicks · ${p.impressions} shown · position ${pos(p.position)}`} />)}
        </Section>
        <Section title="Pages worth writing again" i={5}>
          {s.rewrite.length === 0 ? <Empty title={r.copy.rewriteEmpty ?? ''} /> : s.rewrite.map((p) => (
            <Row key={p.path} title={p.path} detail={`${p.reason === 'position' ? 'Close to page one' : 'Shown, rarely clicked'} · ${p.impressions} shown · position ${pos(p.position)}${p.queries.length ? ` · ${p.queries.map((x) => x.query).join(', ')}` : ''}`} />))}
        </Section>
      </> : null}
    </Page>
  );
}
