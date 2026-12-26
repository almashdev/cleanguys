import { useState } from 'react';
import { View } from 'react-native';
import { Card, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { LiveMap } from '@almash/kit/native-app/LiveMap';
import type { Visitors } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { Go, ListPage, Pill, useOpen, when } from '../staff/parts';
import { useShown } from '../../shown';
import { SITE, askMap, useOps } from './parts';

// The site's /staff/visitors: the Live map (street map where this build has MapLibre, else the list alone), then who is on the
// site and how ready they look. Live now reads again every 10 seconds, the map asks for itself every few seconds while it is on screen.
type Row = Visitors['rows'][number];
export function StaffVisitors({ params }: ScreenProps) {
  const [view, setView] = useState(params.view === 'history' ? 'history' : 'live'); const open = useOpen();
  const r = useOps<Visitors>('visitors', { view }, view === 'live' ? 10 : 0); const v = r.data;
  // a map that did not come is asked for again; once it is here it asks for itself
  const [mapped, setMapped] = useState(false); const map = useOps<unknown>('live_map', {}, mapped ? 0 : 30); const shown = useShown();
  if (map.data && !mapped) setMapped(true);
  return (
    <ListPage<Row> bare title={r.copy.title ?? 'Visitors'} sub={r.copy.sub} read={r} rows={v?.rows ?? []} keyOf={(x) => x.sid}
      empty={view === 'live' ? `Nobody has been on the site in the last ${v?.live_minutes ?? 0} minutes.` : 'No visits recorded yet.'}
      filters={{ options: [['live', 'Live now'], ['history', 'History']], value: view, onChange: setView }}
      top={<View style={{ gap: space.m }}>
        {map.data ? <LiveMap site={SITE} data={map.data} ask={shown ? askMap : undefined} area="Ontario" words={{ lead: 'Lead', order: 'Job' }} onOpen={(href) => open(href)?.()} /> : null}
        <P quiet>{view === 'live' ? `Visits in the last ${v?.live_minutes ?? 0} minutes` : 'Last 30 days'}</P>
      </View>}
      render={(x) => {
        const go = x.lead_id ? open(`/staff/leads/${x.lead_id}`) : null;
        return (
          <Card>
            {go ? <Go title={x.name ?? 'Lead'} onPress={go} /> : <P>Visitor</P>}
            <P quiet>{[x.device, x.referrer, x.from_ad ? 'from an ad' : null].filter(Boolean).join(' · ')}</P>
            <P>{`${x.last_path ?? x.landing ?? ''} · ${x.pages} ${x.pages === 1 ? 'page' : 'pages'}`}</P>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}><Pill value={x.level} /><P>{`Score ${x.score}`}</P></View>
            {x.reasons.length ? <P quiet>{x.reasons.join(', ')}</P> : null}
            <P quiet>{`Last seen ${when(x.last_at)}`}</P>
          </Card>
        );
      }} />
  );
}
