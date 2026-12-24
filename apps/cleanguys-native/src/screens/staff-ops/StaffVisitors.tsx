import { useState } from 'react';
import { View } from 'react-native';
import { Card, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { Visitors } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { Chips, Go, ListPage, Pill, useOpen, when } from '../staff/parts';
import { useOps } from './parts';

// The site's /staff/visitors: who is on the site and how ready they look. Live now reads again every 10 seconds.
type Row = Visitors['rows'][number];
export function StaffVisitors({ params }: ScreenProps) {
  const [view, setView] = useState(params.view === 'history' ? 'history' : 'live'); const open = useOpen();
  const r = useOps<Visitors>('visitors', { view }, view === 'live' ? 10 : 0); const v = r.data;
  return (
    <ListPage<Row> bare title={r.copy.title ?? 'Visitors'} sub={r.copy.sub} read={r} rows={v?.rows ?? []} keyOf={(x) => x.sid}
      empty={view === 'live' ? `Nobody has been on the site in the last ${v?.live_minutes ?? 0} minutes.` : 'No visits recorded yet.'}
      filters={{ options: [['live', 'Live now'], ['history', 'History']], value: view, onChange: setView }}
      top={<P quiet>{view === 'live' ? `${v?.on_site_now ?? 0} on the site now` : 'Last 30 days'}</P>}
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
