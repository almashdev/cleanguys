import { useCallback, useState } from 'react';
import type { AsideRow } from '@almash/kit/src/mail-in/aside.ts';
import { Badge, Button, Note, P } from '@almash/kit/native-app/ui';
import { View } from 'react-native';
import { space } from '@almash/kit/native-app/theme';
import { useGo } from '../../nav';
import { ListPage, when } from '../staff/parts';
import { ops } from './parts';
import { useEvery } from './StaffInbox';

// The Set aside tab of the site's Leads (kit mail-in): emails that made no lead, each with the reason.
export function StaffAside() {
  const go = useGo(); const [rows, setRows] = useState<AsideRow[] | null>(null); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(''); const [no, setNo] = useState<{ id: string; text: string } | null>(null);
  const load = useCallback(async () => { const r = await ops.inbox<AsideRow[]>({ action: 'aside' }); if (r.ok) { setRows(r.data); setError(null); } else setError(r.error); }, []);
  useEvery(load, 60);
  async function customer(id: string) {
    setBusy(id); setNo(null);
    const r = await ops.inbox<{ id: string }>({ action: 'customer', id }); setBusy('');
    if (r.ok) { load(); go('StaffLead', { id: r.data.id }); } else setNo({ id, text: r.error });
  }
  return (
    <ListPage<AsideRow> title="Set aside" sub="Emails that made no lead, each with the reason, newest first." read={{ error, loading: !rows && !error, reload: load }} rows={rows ?? []} keyOf={(r) => r.id} empty="Nothing was set aside."
      render={(r) => (
        <View style={{ gap: space.s }}>
          <Badge kind="warn">{r.reason}</Badge><P>{r.subject}</P><P quiet>{`${r.from} · ${when(r.at)}`}</P>{r.body ? <P>{r.body}</P> : null}
          {r.button ? <Button kind="quiet" title={r.button} busy={busy === r.id} onPress={() => customer(r.id)} /> : null}{no?.id === r.id ? <Note kind="bad">{no.text}</Note> : null}
        </View>)} />
  );
}
