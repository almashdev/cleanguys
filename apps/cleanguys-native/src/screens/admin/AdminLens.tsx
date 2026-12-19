import { P, Badge } from '@almash/kit/native-app/ui';
import { CHANNEL_LABEL, pageName, type LensDevice } from '@almash/kit/lens/model';
import { Page, Section } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';

// REQ-103: the site's /admin/lens overview, natively: the last 7 days, the pages where people get stuck and where visits came
// from (AI answer engines named). Replays, heat maps and the live Watch page draw page copies and stay on the website.
interface Overview { totals: { views: number; sessions: number; rage: number; dead: number; avg_depth: number };
  pages: Array<{ path: string; device: LensDevice; views: number; rage: number; dead: number }>; channels: Array<{ channel: string; group: string; sessions: number }> }
interface Data { overview: Overview; copy: Copy }
export function AdminLens() {
  const r = useAdminRead<Data>('lens'); const d = r.data;
  return (
    <Page title={d?.copy.title ?? 'Lens'} sub={d?.copy.sub} {...r}>
      {d ? (<>
        <Section title="Last 7 days" i={0}>
          <P>{`${d.overview.totals.views} page views in ${d.overview.totals.sessions} visits, read ${d.overview.totals.avg_depth}% on average`}</P>
          <P>{`${d.overview.totals.rage} rage clicks, ${d.overview.totals.dead} dead clicks`}</P>
        </Section>
        {d.overview.pages.map((p, i) => (
          <Section key={`${p.path}|${p.device}`} title={pageName(p)} i={i + 1}>
            <Badge kind="warn">{`${p.rage} rage, ${p.dead} dead`}</Badge>
            <P quiet>{`${p.views} views`}</P>
          </Section>))}
        <Section title="Where visits came from" i={d.overview.pages.length + 1}>
          {d.overview.channels.length ? d.overview.channels.map((c) => <P key={c.channel}>{`${CHANNEL_LABEL[c.channel] ?? c.channel}: ${c.sessions}${c.group === 'ai' ? ' (AI answer engine)' : ''}`}</P>) : <P quiet>No visits kept yet.</P>}
        </Section>
      </>) : null}
    </Page>
  );
}
