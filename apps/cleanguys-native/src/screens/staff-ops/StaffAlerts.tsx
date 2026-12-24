import { useState } from 'react';
import { View } from 'react-native';
import { Note, P } from '@almash/kit/native-app/ui';
import { Empty, Lined } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import type { Alerts, NoticePref } from '../../api/staff-ops';
import { Go, Page, Section, SwitchRow, useOpen, when } from '../staff/parts';
import { OpsForm, ops, useOps } from './parts';

/** One kind of notice with its email switch; a refusal shows under it and the switch goes back. */
function Pref({ x, done }: { x: NoticePref; done: () => Promise<void> }) {
  const [on, setOn] = useState(x.email); const [err, setErr] = useState<string | null>(null);
  const flip = async (v: boolean) => { setOn(v); setErr(null); const r = await ops.act('setNoticePref', { code: x.code, email: v }); if (r.ok) await done(); else { setOn(!v); setErr(r.error); } };
  return (
    <View style={{ paddingVertical: space.m, gap: space.xs }}>
      {x.locked ? <P>{x.label}</P> : <SwitchRow label={x.label} value={on} onChange={flip} />}
      <P quiet>{x.locked ? `${x.trigger} The email always comes.` : x.trigger}</P>
      {err ? <Note kind="bad">{err}</Note> : null}
    </View>
  );
}

// The site's /staff/alerts: the notices that arrived, and which of them also come by email.
export function StaffAlerts() {
  const a = useOps<Alerts>('alerts', {}, 15); const p = useOps<NoticePref[]>('notice_prefs', {}, 0); const open = useOpen();
  const al = a.data; const prefs = p.data ?? [];
  return (
    <Page title={a.copy.title ?? 'Alerts'} sub={a.copy.sub} loading={a.loading} error={a.error} reload={a.reload}>
      <Section title={`${al?.unread ?? 0} unread`} right={al?.unread ? <OpsForm name="readAlerts" label="Mark all as read" kind="quiet" onDone={() => a.reload()} /> : undefined}>
        {(al?.rows ?? []).length === 0 ? <Empty title={a.copy.empty ?? 'No alerts yet.'} /> : (al?.rows ?? []).map((r) => {
          const go = open(r.url); const detail = `${when(r.created_at)}${r.tier === 'urgent' ? ' · urgent' : ''}${r.read_at ? '' : ' · new'}`;
          return go ? <Go key={r.id} title={r.title} detail={detail} onPress={go} /> : <View key={r.id}><P>{r.title}</P><P quiet>{detail}</P></View>;
        })}
      </Section>
      <Section title="Your notification preferences" i={1}>
        <P quiet>{a.copy.prefs}</P>
        <Lined>{prefs.map((x) => <Pref key={x.code} x={x} done={p.reload} />)}</Lined>
      </Section>
    </Page>
  );
}
