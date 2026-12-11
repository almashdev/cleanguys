import { Text } from 'react-native';
import { Card, H1, P } from '@almash/kit/native-app/ui';
import { type, useTheme } from '@almash/kit/native-app/theme';
import { dateTo } from '../../api/client';
import { useGo } from '../../nav';
import { ListScreen, Loaded, cl, useLoad } from './parts';

/** Updates: everything we sent about quotes, jobs and invoices, newest first, so a missed email is never lost. */
export function ClientUpdates() {
  const go = useGo(); const s = useLoad(cl.account); const { c } = useTheme();
  return (
    <Loaded s={s}>{(a) => (
      <ListScreen groups={[]} onRefresh={s.load} onNew={() => go('ClientRequest')} newLabel="Quote"
        header={<><H1>Updates</H1><P>What we sent you about your quotes, jobs and invoices. Emails always come. To get urgent texts too, turn them on in Settings.</P></>}
        items={a.updates.map((u, i) => ({ key: String(i), group: 'all', text: `${u.label} ${u.number ?? ''}`, node: <Text style={{ fontSize: type.body, color: c.text }}><Text style={{ color: c.text2 }}>{dateTo(u.at)}</Text> {u.label}{u.number ? `, ${u.number}` : ''}</Text> }))}
        empty={<Card><P>Nothing yet. Updates appear here when you ask for a quote.</P></Card>} />
    )}</Loaded>
  );
}
