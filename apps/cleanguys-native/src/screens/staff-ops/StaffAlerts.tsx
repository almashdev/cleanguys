import { View } from 'react-native';
import { Card, Empty, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { Alerts, NoticePref } from '../../api/staff-ops';
import { Go, Page, Section, useOpen, when } from '../staff/parts';
import { OpsForm, useOps } from './parts';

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
        {prefs.map((x) => (
          <Card key={x.code}>
            <P>{x.label}</P><P quiet>{x.trigger}</P>
            {x.locked ? <P quiet>Email always on</P> : <View style={{ gap: space.s }}><OpsForm name="setNoticePref" label={x.email ? `Turn the email off: ${x.label}` : `Turn the email on: ${x.label}`} kind="quiet" hidden={{ code: x.code, email: !x.email }} onDone={() => p.reload()} /></View>}
          </Card>
        ))}
      </Section>
    </Page>
  );
}
