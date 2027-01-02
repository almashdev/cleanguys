import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { CHANNEL_WORD, INBOX_EMPTY, INBOX_TABS, answerSubject, newestShown, waitFor, wayFirst, wayNow, type Channel, type InboxLine, type InboxList, type InboxRow, type InboxTab, type InboxThread, type InboxWay } from '@almash/kit/src/inbox/model.ts';
import { Badge, Button, Card, Field, Note, P, Skeleton } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { Screen } from '../../guide-scroll';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { useShown } from '../../shown';
import { Empty, LinkRow } from '../../ui/rows';
import { beside } from '../../ui/split';
import { Title } from '../../ui/title';
import { Chips, Go, ListPage, Section, useMe, useOpen, when } from '../staff/parts';
import { ops } from './parts';

// The site's /staff/inbox (kit inbox): chats, texts, emails and forms, one conversation for each person, who waits first. The
// answer goes the way the newest message came in. The database decides what the person sees and may do.
export interface InboxCopy { title: string; sub: string; subject: string; line: string }
export const askInbox = <T,>(body: Record<string, unknown>) => ops.inbox<{ data: T; copy: InboxCopy }>(body);
export function useEvery(fn: () => void, seconds: number) {
  const shown = useShown();
  useEffect(() => {
    Promise.resolve().then(fn);
    if (!shown) return;
    const t = setInterval(() => { if (AppState.currentState === 'active') fn(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [fn, shown, seconds]);
}

function Conversations() {
  const go = useGo(); const me = useMe(); // only an Admin reads what was set aside here; Sales has Set aside on Leads
  const [tab, setTab] = useState<InboxTab>('waiting'); const [q, setQ] = useState(''); const [find, setFind] = useState('');
  const [list, setList] = useState<InboxList | null>(null); const [copy, setCopy] = useState<InboxCopy | null>(null); const [error, setError] = useState<string | null>(null); const asked = useRef(0);
  const load = useCallback(async () => {
    const n = ++asked.current; const r = await askInbox<InboxList>({ action: 'read', what: 'list', tab, q: find });
    if (n !== asked.current) return; // an older answer never replaces a newer one
    if (r.ok) { setList(r.data.data); setCopy(r.data.copy); setError(null); } else setError(r.error);
  }, [tab, find]);
  useEvery(load, 15);
  useEffect(() => { const t = setTimeout(() => setFind(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const counts: Partial<Record<InboxTab, number>> = list?.counts ?? {};
  const tabs = INBOX_TABS.filter(([k]) => k !== 'aside' || me?.role === 'admin').filter(([k]) => k !== 'link' || counts.link || tab === k).map(([k, w]) => [k, counts[k] ? `${w} ${counts[k]}` : w] as const);
  return (
    <View style={{ flex: 1 }}>
      <ListPage<InboxRow> title={copy?.title ?? 'Inbox'} sub={copy?.sub} read={{ error, loading: !list && !error && !copy, reload: load }} rows={list?.rows ?? []} keyOf={(r) => r.c}
        top={<><Field label="Find a conversation" value={q} onChangeText={setQ} maxLength={80} placeholder="Name, email, phone or words" autoCapitalize="none" autoCorrect={false} />
          {find ? null : <Chips label="Show" options={tabs} value={tab} onChange={(v) => { setList(null); setTab(v as InboxTab); }} />}</>}
        empty={!list ? '' : find ? 'No conversation has that.' : INBOX_EMPTY[tab]}
        render={(r) => <LinkRow title={r.name ?? 'Visitor'} trailing={when(r.at)} onPress={() => go('StaffInbox', { id: r.c })} status={r.waits ? `Waits ${waitFor(r.since)}` : undefined} tone="bad"
          detail={[`${r.ours ? 'You: ' : ''}${r.words}`, [...r.channels.map((x) => CHANNEL_WORD[x]), r.guess ? `May be ${r.guess}` : null, r.with].filter(Boolean).join(' · ')].join('\n')} />} />
    </View>
  );
}

function Line({ l, before }: { l: InboxLine; before?: InboxLine }) {
  const { c } = useTheme(); const ours = l.sent && !l.note;
  return (
    <View style={{ maxWidth: '85%', alignSelf: l.sent ? 'flex-end' : 'flex-start', gap: space.xs, padding: space.m, borderRadius: 14, backgroundColor: ours ? c.ink : c.surface, borderWidth: l.note ? 1 : 0, borderColor: c.warn }}>
      {l.subject && l.subject !== before?.subject ? <Text style={{ color: ours ? c.onInk : c.text, fontSize: type.body, fontWeight: '700' }}>{l.subject}</Text> : null}
      {l.body ? <Text selectable style={{ color: ours ? c.onInk : c.text, fontSize: type.body }}>{l.body}</Text> : null}
      <Text style={{ color: ours ? c.onInk : c.text2, fontSize: type.small }}>{[l.note ? 'Only staff' : CHANNEL_WORD[l.channel], l.sent ? l.who : null, when(l.at), l.state].filter(Boolean).join(' · ')}</Text>
    </View>
  );
}

/** One person answers at a time (0250): the others read who writes, and typing says it for you. */
function useAnswering(c: string) {
  const [by, setBy] = useState<string | null>(null); const last = useRef(0);
  const ask = useCallback(async (what: 'hold' | 'drop' | 'look') => { const r = await ops.inbox<{ by: string | null }>({ action: 'answering', c, do: what }); return r.ok ? r.data.by : null; }, [c]);
  const look = useCallback(() => { void ask('look').then(setBy); }, [ask]);
  useEvery(look, 15);
  useEffect(() => () => { if (last.current) void ask('drop'); }, [ask]);
  const typed = (text: string) => {
    if (!text.trim()) { if (last.current) { last.current = 0; void ask('drop').then(setBy); } return; }
    if (Date.now() - last.current < 30_000) return;
    last.current = Date.now();
    void ask('hold').then((name) => { if (name) last.current = 0; setBy(name); });
  };
  return { by, typed };
}

function Answer({ t, start, act }: { t: InboxThread; start: string; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [by, setBy] = useState<Channel | undefined>(wayFirst(t)?.channel); const [text, setText] = useState(''); const [subject, setSubject] = useState<string | null>(null);
  const [held, setHeld] = useState<InboxWay | null>(null); const [busy, setBusy] = useState(false);
  const now = useAnswering(t.c); const way = wayNow(t.ways, by, held)!; const title = subject ?? answerSubject(t.lines, start); const mail = way.channel === 'email';
  async function send() {
    setBusy(true);
    const ok = await act(mail ? { action: 'email', id: way.id, to: way.to, subject: title, body: text } : { action: 'do', do: 'reply', c: t.c, channel: way.channel, id: way.id, body: text });
    setBusy(false); setHeld(null); // refused because their address changed: it shows the new one now
    if (ok) { setText(''); setSubject(null); now.typed(''); } // refused: what was typed stays
  }
  return (
    <View style={{ gap: space.m }}>
      {now.by ? <Note kind="warn">{`${now.by} is answering this person now. You can read along. Write when they are done.`}</Note> : null}
      {t.ways.length > 1 ? <Chips label="Answer by" options={t.ways.map((w) => [w.channel, CHANNEL_WORD[w.channel]] as const)} value={way.channel} onChange={(v) => { setBy(v as Channel); setHeld(text ? t.ways.find((w) => w.channel === v) ?? null : null); }} /> : null}
      {mail ? <Field label="Subject" value={title} onChangeText={setSubject} maxLength={200} /> : null}
      <Field label={way.channel === 'chat' ? 'Answer in the chat' : `${CHANNEL_WORD[way.channel]} to ${way.to ?? 'them'}`} value={text} multiline maxLength={mail ? 20000 : 2000} onChangeText={(v) => { setText(v); now.typed(v); setHeld((h) => (v ? h ?? way : null)); }} />
      <Button title="Send" busy={busy} disabled={text.trim().length < (mail ? 2 : 1) || (mail && !title.trim())} onPress={send} />
    </View>
  );
}

/** Whom it belongs to: yes or no to a suggestion, a search, and "Not theirs" for one that was joined. Nothing here sends anything. */
function Belongs({ t, act }: { t: InboxThread; act: (b: Record<string, unknown>) => Promise<boolean> }) {
  const [on, setOn] = useState(false); const [q, setQ] = useState(''); const [found, setFound] = useState<Array<{ key: string; label: string; detail?: string }> | null>(null);
  const joined = t.parts.filter((p) => p.link); const link = (to: string) => act({ action: 'do', do: 'link', c: t.c, to });
  useEffect(() => {
    let live = true;
    const h = setTimeout(async () => {
      if (q.trim().length < 2) { setFound(null); return; }
      const r = await askInbox<Array<{ key: string; label: string; detail?: string }>>({ action: 'read', what: 'find', q });
      if (live && r.ok) setFound(r.data.data);
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [q]);
  return (
    <>
      {t.guess ? <Card><P>{`Is this ${t.guess.label ?? 'the same person'}?`}</P><Button title="Yes, link" onPress={() => link(t.guess!.key)} /><Button kind="quiet" title="Not them" onPress={() => act({ action: 'do', do: 'unlink', c: t.c, to: t.guess!.key })} /></Card> : null}
      {!t.person || joined.length ? <Button kind="quiet" title={t.person ? 'Linked conversations' : 'Link to a customer'} onPress={() => setOn(!on)} /> : null}
      {on ? <Card>
        {t.person ? null : <Field label="Find a customer or a lead" value={q} onChangeText={setQ} maxLength={80} placeholder="Name, email or phone" autoCapitalize="none" autoCorrect={false} />}
        {found ? found.length ? found.filter((f) => f.key !== t.c).map((f) => <Go key={f.key} title={f.label} detail={f.detail} onPress={() => link(f.key)} />) : <P quiet>Nobody found.</P> : null}
        {joined.map((p) => <View key={p.conv} style={{ gap: space.s }}><P>{`${CHANNEL_WORD[p.channel]}, ${when(p.at)}`}</P><Button kind="quiet" title="Not theirs" onPress={() => act({ action: 'do', do: 'unlink', c: t.c, conv: p.conv })} /></View>)}
      </Card> : null}
    </>
  );
}

function Thread({ id }: { id: string }) {
  const go = useGo(); const open = useOpen();
  const [key, setKey] = useState(id); const [t, setT] = useState<InboxThread | null>(null); const [copy, setCopy] = useState<InboxCopy | null>(null); const [error, setError] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await askInbox<InboxThread>({ action: 'read', what: 'thread', c: key });
    if (r.ok) { setT(r.data.data); setCopy(r.data.copy); setError(null); } else setError(r.error);
  }, [key]);
  useEvery(load, 10);
  const act = async (b: Record<string, unknown>): Promise<boolean> => {
    setError(null); setBusy(true);
    const r = await askInbox<{ c?: string } | null>(b); setBusy(false);
    if (!r.ok) { setError(r.error); return false; }
    const c = r.data.data?.c; // linking changes the key of the conversation: follow it
    if (c && c !== key) setKey(c); else await load();
    return true;
  };
  if (!t) return <Screen>{error ? <><Note kind="bad">{error}</Note><Button kind="quiet" title="Try again" onPress={load} /></> : <Skeleton lines={5} />}</Screen>;
  const card = open(t.card?.url); const may = t as InboxThread & { can_take?: boolean; can_done?: boolean };
  return (
    <Screen onRefresh={load}>
      <Title>{t.name ?? 'Visitor'}</Title>
      {t.waits ? <Badge kind="warn">{`Waits ${waitFor(t.since)}`}</Badge> : null}
      {t.with ? <P quiet>{`With ${t.with}`}</P> : null}
      {card ? <Go title="Open the job" onPress={card} /> : t.lead && open(`/staff/leads/${t.lead}`) ? <Go title="Open the lead" onPress={open(`/staff/leads/${t.lead}`)!} /> : null}
      {t.person ? <Go title="Messages and history" onPress={() => go('StaffHistory', { id: t.person! })} /> : null}
      <View style={{ gap: space.s }}>
        {t.more ? <P quiet>The newest 200 messages.</P> : null}
        {t.lines.length ? t.lines.map((l, i) => <Line key={`${l.conv}${l.at}${i}`} l={l} before={t.lines[i - 1]} />) : <Empty title="No messages yet." />}
      </View>
      {error ? <Note kind="bad">{error}</Note> : null}
      {t.ways.length ? <Answer key={t.c} t={t} start={copy?.subject ?? ''} act={act} /> : null}
      {may.can_take ? <>
        {t.mine ? <Button kind="quiet" title="Give back" busy={busy} onPress={() => act({ action: 'do', do: 'release', c: t.c })} /> : <Button kind="quiet" title={t.with ? `Take from ${t.with}` : 'Take it'} busy={busy} onPress={() => act({ action: 'do', do: 'take', c: t.c })} />}
      </> : null}
      {t.waits && may.can_done ? <Button kind="quiet" title="No answer needed" busy={busy} onPress={() => act({ action: 'do', do: 'done', c: t.c, at: newestShown(t.lines) })} /> : null}
      {t.can_link ? <Belongs key={`b${t.c}`} t={t} act={act} /> : null}
      {t.card?.records?.length ? <Section title="Their work"><>{t.card.records.map((r) => { const to = open(r.url); return to ? <Go key={r.label} title={r.label} detail={r.status ?? undefined} onPress={to} /> : <P key={r.label}>{r.label}</P>; })}</></Section> : null}
    </Screen>
  );
}
function List({ params }: Partial<ScreenProps>) { return params?.id ? <Thread key={params.id} id={params.id} /> : <Conversations />; }
const Inbox = beside({ opens: ['StaffInbox'], title: 'Inbox', icon: 'mail', empty: 'Choose a conversation to see it here.' }, List);
/** An alert or a To do opens one conversation: /staff/inbox?c=. An old link to a text has its number alone: /staff/messages?id= */
export function StaffInbox({ params }: ScreenProps) { const id = params.id ?? params.c ?? ''; return <Inbox params={id ? { id: /^[0-9a-f-]{36}$/.test(id) ? `text:${id}` : id } : params} />; }
