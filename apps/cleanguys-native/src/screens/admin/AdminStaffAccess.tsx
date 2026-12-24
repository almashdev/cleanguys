import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { Page, Pill, Section, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/staff-access: who used the portal last, who is suspended for not using it, and Restore access.
interface Person { id: string; name: string; role: string; owner: boolean; last_seen_at: string | null; suspended_at: string | null; reason: string | null; restore_requested_at: string | null; chats: string[] }

export function AdminStaffAccess() {
  const r = useAdminRead<{ days: number; rows: Person[]; sub: string; copy: Copy }>('staff_access'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  const out = (d?.rows ?? []).filter((x) => x.suspended_at);
  return (
    <Page title={C.title ?? 'Staff access'} sub={d?.sub} {...r}>
      {d ? <>
        <Section title={`${C.suspended} (${out.length})`} i={0}>
          {out.length === 0 ? <Empty title={C.empty} /> : out.map((x) => (
            <View key={x.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{x.name}</P><Pill value={x.role} />
              <P quiet>{`${x.reason ?? ''} · ${C.since} ${when(x.suspended_at)}${x.restore_requested_at ? ` · ${C.asked} ${when(x.restore_requested_at)}` : ''}`}</P>
              <AdminForm name="restoreStaff" label={C.restore} hidden={{ staff_id: x.id }} onDone={r.reload} />
            </View>))}
        </Section>
        <Section title={C.everyone} i={1}>
          {d.rows.map((x) => (
            <View key={x.id} style={{ gap: space.xs, paddingBottom: space.s }}>
              <P>{x.name}</P><Pill value={x.owner ? 'admin' : x.role} />
              <P quiet>{`${x.last_seen_at ? `${C.lastUsed} ${when(x.last_seen_at)}` : C.never}${x.chats.length ? ` · ${C.chats}: ${x.chats.join(', ')}` : ` · ${C.chatsNone}`}`}</P>
            </View>))}
        </Section>
      </> : null}
    </Page>
  );
}
