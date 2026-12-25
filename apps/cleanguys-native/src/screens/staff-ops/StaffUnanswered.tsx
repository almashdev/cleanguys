import { Linking, View } from 'react-native';
import { Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { telUrl, type Unanswered } from '../../api/staff-ops';
import { Pill, ListPage, useOpen, when } from '../staff/parts';
import { useOps } from './parts';
import { phoneText } from '../../ui/phone';

// The site's /staff/unanswered: every new lead and every text with no reply, oldest first, late ones marked.
type Row = Unanswered['rows'][number] & { wait: string };
export function StaffUnanswered() {
  const r = useOps<{ sla_minutes: number; rows: Row[] }>('unanswered', {}, 15); const open = useOpen();
  const rows = r.data?.rows ?? []; const late = rows.filter((x) => x.late).length;
  return (
    <ListPage<Row> bare title={r.copy.title ?? 'Unanswered'} sub={r.copy.sub} read={r} rows={rows} keyOf={(x) => `${x.kind}-${x.ref}`} empty={r.copy.empty ?? ''}
      top={<H2>{`${rows.length} waiting${late ? `, ${late} late` : ''}`}</H2>}
      render={(x) => {
        const go = open(x.url);
        return (
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.s }}><P>{x.who === x.phone ? phoneText(x.who) : x.who}</P><Pill value={x.late ? 'hot' : 'waiting'} /></View>
            <P quiet>{`${x.kind === 'lead' ? 'New lead' : 'Text'} · since ${when(x.since)} · ${x.wait}`}</P>
            <P>{x.preview}</P>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {x.phone ? <Button title="Call" onPress={() => Linking.openURL(telUrl(x.phone!))} /> : null}
              {go ? <Button kind="quiet" title={x.kind === 'lead' ? 'Open' : 'Reply'} onPress={go} /> : null}
            </View>
          </Card>
        );
      }} />
  );
}
