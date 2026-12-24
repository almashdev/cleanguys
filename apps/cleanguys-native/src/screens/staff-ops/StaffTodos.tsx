import { View } from 'react-native';
import { Card, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { Todo } from '../../api/staff-ops';
import { Go, ListPage, useOpen, when } from '../staff/parts';
import { OpsForm, useOps } from './parts';

// The site's /staff/todos: follow-ups that open by themselves when a request arrives and close when it is handled.
export function StaffTodos() {
  const r = useOps<Todo[]>('todos', {}, 15); const open = useOpen(); const rows = r.data ?? [];
  return (
    <ListPage<Todo> bare title={r.copy.title ?? 'To do'} sub={r.copy.sub} read={r} rows={rows} keyOf={(t) => t.id} empty={r.copy.empty ?? ''} top={<P quiet>{`${rows.length} open`}</P>}
      render={(t) => {
        const detail = [t.detail, t.due_at ? `due ${when(t.due_at)}` : null, t.overdue ? 'overdue' : null, t.assignee_name ?? (t.role ? `for ${t.role}` : null)].filter(Boolean).join(' · ');
        const go = open(t.url);
        return (
          <Card>
            {go ? <Go title={t.title} detail={detail} onPress={go} /> : <><P>{t.title}</P>{detail ? <P quiet>{detail}</P> : null}</>}
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <View style={{ flex: 1 }}><OpsForm name="snoozeTodo" label="Tomorrow" kind="quiet" hidden={{ id: t.id }} onDone={() => r.reload()} /></View>
              <View style={{ flex: 1 }}><OpsForm name="closeTodo" label="Done" hidden={{ id: t.id }} onDone={() => r.reload()} /></View>
            </View>
          </Card>
        );
      }} />
  );
}
