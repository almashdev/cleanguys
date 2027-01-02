import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Badge, Button, Card, Field, Note, P, Row, Skeleton } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { CHAT_FILTERS, CHAT_WORDS, type ChatRow, type ChatThread, type Copy } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { SwitchRow, ListPage } from '../staff/parts';
import { replyReach, tasteLine } from '@almash/kit/src/chat/reply-path.ts';
import { ops } from './parts';
import { PhoneNumber } from '../staff/PhoneNumber';
import { covered, phoneText } from '../../ui/phone';
import { Title } from '../../ui/title';

// The site's /staff/chat (kit chat inbox): every visitor chat, the assistant's replies and the hand-overs waiting for a
// person. The list and the open chat read again every 4 seconds while on screen. Take over, reply, add a staff-only note,
// hand back, close and reopen, as the site's inbox does.
function useEvery(fn: () => void, seconds: number) {
  const focused = useIsFocused(); const ref = useRef(fn); ref.current = fn;
  useEffect(() => {
    Promise.resolve().then(() => ref.current());
    if (!focused) return;
    const t = setInterval(() => { if (AppState.currentState === 'active') ref.current(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [focused, seconds]);
}

function Inbox() {
  const go = useGo();
  const [filter, setFilter] = useState('open'); const [rows, setRows] = useState<ChatRow[]>([]); const [copy, setCopy] = useState<Copy>({}); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const r = await ops.chat<{ chats: ChatRow[]; copy: Copy }>({ action: 'inbox', status: filter });
    if (r.ok) { setRows(r.data.chats ?? []); setCopy(r.data.copy); setError(null); } else setError(r.error);
    setLoading(false);
  }, [filter]);
  useEvery(load, 4);
  return (
    <ListPage<ChatRow> bare title={copy.title ?? 'Live chat'} sub={copy.sub} read={{ error, loading, reload: load }} rows={rows} keyOf={(r) => r.id} empty="No chats here."
      filters={{ options: CHAT_FILTERS, value: filter, onChange: (v) => { setLoading(true); setFilter(v); } }}
      render={(r) => <Card><Row title={`${r.name ?? r.number}${r.unread > 0 ? ` (${r.unread} new)` : ''}`} detail={r.last_body ?? ''} trailing={CHAT_WORDS[r.status] ?? r.status} onPress={() => go('StaffChat', { id: r.id })} /></Card>} />
  );
}

function Bubble({ m }: { m: ChatThread['messages'][number] }) {
  const { c } = useTheme(); const them = m.sender === 'visitor';
  return (
    <View style={{ maxWidth: '85%', alignSelf: them ? 'flex-start' : 'flex-end', backgroundColor: m.staff_only ? c.surface : them ? c.surface : c.ink, borderRadius: 14, padding: space.m, borderWidth: m.staff_only ? 1 : 0, borderColor: c.warn }}>
      <Text style={{ color: them || m.staff_only ? c.text : c.onInk, fontSize: type.body, fontStyle: m.staff_only ? 'italic' : 'normal' }}>
        {m.staff_only ? 'Staff only: ' : ''}{m.sender === 'staff' && m.staff ? `${m.staff}: ` : ''}{m.body}
      </Text>
    </View>
  );
}

function Open({ id }: { id: string }) {
  const [t, setT] = useState<ChatThread | null>(null); const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState(''); const [note, setNote] = useState(false); const [busy, setBusy] = useState(false); const typed = useRef(0);
  const load = useCallback(async () => {
    const r = await ops.chat<ChatThread>({ action: 'thread', id });
    if (r.ok && r.data.id) { setT(r.data); setError(null); } else if (!r.ok) setError(r.error);
  }, [id]);
  useEvery(load, 4);
  async function act(action: string, extra: Record<string, unknown> = {}) {
    setError(null); setBusy(true);
    const r = await ops.chat<Record<string, unknown>>({ action, id, ...extra }); setBusy(false);
    if (!r.ok) { setError(r.error); return false; }
    await load(); return true;
  }
  async function send() { const b = text.trim(); if (b && (await act(note ? 'note' : 'reply', { body: b }))) setText(''); }
  if (!t) return <Screen>{error ? <Note kind="bad">{error}</Note> : <Skeleton lines={5} />}</Screen>;
  return (
    <Screen>
      <Title>{t.name ?? t.number}</Title>
      <Badge kind={t.status === 'waiting' ? 'warn' : t.status === 'closed' ? 'accent' : 'ok'}>{CHAT_WORDS[t.status] ?? t.status}</Badge>
      <P quiet>{[t.email, t.phone && !covered(t.phone) && phoneText(t.phone), t.page].filter(Boolean).join(' · ') || 'No contact yet'}{t.visitor_online ? ' · on the site now' : ''}</P>
      {covered(t.phone) ? <PhoneNumber value={t.phone} kind="chat" id={t.id} /> : null}
      {t.reason ? <Note kind="warn">{`Handed over: ${t.reason}`}</Note> : null}
      {tasteLine(t.tastes) ? <P>{tasteLine(t.tastes)}</P> : null}
      {t.status !== 'human' && t.status !== 'closed' ? <Button title="Take this chat" busy={busy} onPress={() => act('take')} /> : null}
      {t.status === 'human' ? <Button kind="quiet" title="Hand back" busy={busy} onPress={() => act('release')} /> : null}
      {t.status !== 'closed' ? <Button kind="quiet" title="Close" busy={busy} onPress={() => act('close')} /> : <Button kind="quiet" title="Reopen" busy={busy} onPress={() => act('reopen')} />}
      <View style={{ gap: space.s }}>
        {t.messages.length === 0 ? <Empty title="No messages yet." /> : t.messages.map((m) => <Bubble key={m.id} m={m} />)}
        {t.visitor_typing ? <P quiet>The visitor is typing…</P> : null}
      </View>
      {error ? <Note kind="bad">{error}</Note> : null}
      {t.status !== 'closed' ? (
        <View style={{ gap: space.m }}>
          {note ? null : replyReach(t).ok ? <P quiet>{replyReach(t).text}</P> : <Note kind="warn">{replyReach(t).text}</Note>}
          <Field label={note ? 'Staff-only note' : 'Reply'} value={text} multiline maxLength={2000} placeholder={note ? 'A note only staff see' : 'Reply to the visitor'}
            onChangeText={(v) => { setText(v); if (!note && Date.now() - typed.current > 3000) { typed.current = Date.now(); ops.chat({ action: 'typing', id }); } }} />
          <SwitchRow label="Staff-only note" value={note} onChange={setNote} />
          <Button title={note ? 'Add note' : 'Send'} busy={busy} disabled={!text.trim()} onPress={send} />
        </View>
      ) : null}
    </Screen>
  );
}
function List({ params }: ScreenProps) { return params.id ? <Open id={params.id} /> : <Inbox />; }
const Chats = beside({ opens: ['StaffChat'], title: 'Live chat', icon: 'chat', empty: 'Choose a chat to see it here.' }, List);
/** An alert or a line of Unanswered opens one chat: /staff/chat?c= */
export function StaffChat({ params }: ScreenProps) { return <Chats params={params.c && !params.id ? { id: params.c } : params} />; }
