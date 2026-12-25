import { Linking, Text, View } from 'react-native';
import { Button, Card, Note, P, Row } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { telUrl, type Thread } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { phoneText } from '../../ui/phone';
import { ListPage, Page, Section, when } from '../staff/parts';
import { useOps } from './parts';

// The site's /staff/messages: every customer text in one inbox, newest first; one conversation opens beside it on the
// site and on its own screen here. Replies go out through the shared phone line, so the app reads and calls.
function Bubble({ m }: { m: { direction: 'in' | 'out'; body: string; at: string } }) {
  const { c } = useTheme(); const out = m.direction === 'out';
  return (
    <View style={{ maxWidth: '85%', alignSelf: out ? 'flex-end' : 'flex-start', backgroundColor: out ? c.ink : c.surface, borderRadius: 14, padding: space.m, gap: space.xs }}>
      <Text style={{ color: out ? c.onInk : c.text, fontSize: type.body }}>{m.body}</Text>
      <Text style={{ color: out ? c.onInk : c.text2, fontSize: type.small }}>{when(m.at)}</Text>
    </View>
  );
}
function List({ params }: ScreenProps) {
  const go = useGo(); const id = params.id ?? '';
  const r = useOps<Thread[]>('messages', id ? { id } : {}, id ? 6 : 15);
  const threads = r.data ?? []; const open = threads.find((t) => t.id === id) ?? null;
  if (id) {
    if (!open) return <Page title={r.copy.title ?? 'Messages'} loading={r.loading} error={r.error ?? (r.loading ? null : 'That conversation was not found.')} reload={r.reload} />;
    return (
      <Page title={open.name ?? phoneText(open.phone)} sub={r.copy.title}>
        <Section title="Conversation">
          {(open.messages ?? []).length === 0 ? <P quiet>No messages yet.</P> : (open.messages ?? []).map((m, i) => <Bubble key={i} m={m} />)}
        </Section>
        <Button title={`Call ${phoneText(open.phone)}`} onPress={() => Linking.openURL(telUrl(open.phone))} />
        {open.opted_out ? <Note kind="warn">{r.copy.optedOut}</Note> : null}
      </Page>
    );
  }
  return (
    <ListPage<Thread> bare title={r.copy.title ?? 'Messages'} sub={r.copy.sub} read={r} rows={threads} keyOf={(t) => t.id} empty={r.copy.empty ?? ''}
      top={<P quiet>{`${threads.length} conversations`}</P>}
      render={(t) => <Card><Row title={`${t.name ?? phoneText(t.phone)}${t.unread > 0 ? ` (${t.unread} new)` : ''}`} detail={t.last ? `${t.last.direction === 'out' ? 'You: ' : ''}${t.last.body}` : ''} trailing={when(t.last_at)} onPress={() => go('StaffMessages', { id: t.id })} /></Card>} />
  );
}
export const StaffMessages = beside({ opens: ['StaffMessages'], title: 'Messages', icon: 'chat', empty: 'Choose a conversation to see it here.' }, List);
