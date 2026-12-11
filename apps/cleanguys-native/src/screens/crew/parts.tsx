import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import type { Answer } from '@almash/kit/native-app/api-core';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import { Button, Card, Field, H2, Note, P, Row, Sheet, Skeleton, success } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { api } from '../../session';
import { createCrewApi } from '../../api/crew';
import { guideScroll } from '../../guide-scroll';

/** The crew API on this phone's crew sign-in. */
export const crewApi = createCrewApi(api.call);

/** Load a page's data; `reload` runs it again (pull to refresh, after a save). `err` is the words to show; `offline` is true when there was no signal. */
export function useLoad<T>(fn: () => Promise<Answer<T>>) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null); const [offline, setOffline] = useState(false);
  const ref = useRef(fn); ref.current = fn;
  const reload = useCallback(async () => {
    const r = await ref.current();
    if (r.ok) { setData(r.data); setErr(null); setOffline(false); } else { setErr(r.error); setOffline(r.code === 'offline'); }
  }, []);
  useEffect(() => { Promise.resolve().then(reload); }, [reload]);
  return { data, err, offline, reload };
}

/** A save or a send: busy while it runs, the server's words after. */
export function useAct() {
  const [busy, setBusy] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null); const [bad, setBad] = useState<string | null>(null);
  const run = useCallback(async (key: string, fn: () => Promise<Answer<unknown>>, then?: (d: unknown) => void | Promise<void>) => {
    setBusy(key); setOk(null); setBad(null);
    const r = await fn();
    setBusy(null);
    if (r.ok) { success(); setOk((r.data as { message?: string } | null)?.message ?? 'Saved.'); await then?.(r.data); return true; }
    setBad(r.error); return false;
  }, []);
  return { busy, ok, bad, run };
}
export function Result({ ok, bad }: { ok: string | null; bad: string | null }) { return <>{bad ? <Note kind="bad">{bad}</Note> : null}{ok ? <Note kind="ok">{ok}</Note> : null}</>; }

/** What a page shows before its data: a skeleton, or the reason and a retry (no signal or a refusal). */
export function Waiting({ err, offline, retry }: { err: string | null; offline: boolean; retry: () => void }) {
  if (!err) return <Skeleton lines={5} />;
  return <Card><Note kind="bad">{err}</Note>{offline ? <P quiet>The page opens again once the signal is back.</P> : null}<Button kind="quiet" title="Try again" onPress={retry} /></Card>;
}

/** A page of cards that pulls down for refresh, search and its actions (kit PullActionsList). */
export function PageList({ items, onRefresh, actions, onAction, onSearch, header }: { items: ReactNode[]; onRefresh: () => Promise<unknown> | void; actions?: PullAction[]; onAction?: (id: string) => void; onSearch?: () => void; header?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<ReactNode> renderScrollComponent={guideScroll} data={items} keyExtractor={(_, i) => String(i)} renderItem={({ item }) => <>{item}</>} onRefresh={onRefresh} actions={actions} onAction={onAction ?? (() => {})} hasSearch={!!onSearch} onSearch={onSearch}
        header={header} contentContainerStyle={{ padding: space.l, gap: space.m }} keyboardShouldPersistTaps="handled" />
    </View>
  );
}

/** The search field that a short pull shows; `shown` is the list filtered by the words typed. */
export function useSearch<T>(rows: T[], text: (r: T) => string) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const filter = <U,>(list: U[], t: (r: U) => string) => (q.trim() ? list.filter((r) => t(r).toLowerCase().includes(q.trim().toLowerCase())) : list);
  const shown = filter(rows, text);
  const bar = open ? <Field label="Search" value={q} onChangeText={setQ} autoFocus autoCapitalize="none" returnKeyType="search" /> : null;
  return { shown, filter, searching: q.trim() !== '', bar, show: () => setOpen(true), reset: () => { setOpen(false); setQ(''); }, open };
}

export const Head = ({ children }: { children: ReactNode }) => <H2>{children}</H2>;

/** A yes or no line (a checkbox or a switch on the site): the whole row is one 44 pt target. */
export function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return <Row title={label} trailing={on ? 'On' : 'Off'} onPress={() => onChange(!on)} />;
}

/** One choice from a list (a select on the site): a labelled button that opens a sheet. */
export function Pick({ label, value, options, onChange }: { label: string; value: string; options: Array<[string, string]>; onChange: (v: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const cur = options.find(([v]) => v === value)?.[1] ?? 'Choose';
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{label}</Text>
      <Button kind="quiet" title={cur} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        {options.map(([v, l]) => <Row key={v} title={l} trailing={v === value ? 'Chosen' : ''} onPress={() => { onChange(v); setOpen(false); }} />)}
      </Sheet>
    </View>
  );
}

/** What stops a form from sending, next to its button (the site lists it too). */
export const Missing = ({ list }: { list: string[] }) => (list.length ? <Note kind="warn">Add {list.join(', ')} to send.</Note> : null);
