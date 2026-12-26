import { Card, P } from '@almash/kit/native-app/ui';
import { dateTo } from '../../api/client';
import { useGo } from '../../nav';
import { LinkRow } from '../../ui/rows';
import { ListScreen, Loaded, cl, useLoad } from './parts';
import { Title } from '../../ui/title';

/** Updates: everything we sent about quotes, jobs and invoices, newest first, so a missed email is never lost. */
export function ClientUpdates() {
  const go = useGo(); const s = useLoad(cl.account);
  return (
    <Loaded s={s}>{(a) => (
      <ListScreen groups={[]} onRefresh={s.load} onNew={() => go('ClientRequest')} newLabel="Quote"
        header={<><Title>Updates</Title><P>What we sent you about your quotes, jobs and invoices. Emails always come. To get urgent texts too, turn them on in Settings.</P></>}
        items={a.updates.map((u, i) => ({ key: String(i), group: 'all', text: `${u.label} ${u.number ?? ''}`, node: <LinkRow icon="bell" title={u.label} detail={[dateTo(u.at), u.number].filter(Boolean).join(', ')} /> }))}
        empty={<Card><P>Nothing yet. Updates appear here when you ask for a quote.</P></Card>} />
    )}</Loaded>
  );
}
