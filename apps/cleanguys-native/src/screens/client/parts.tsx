import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Button, Card, Empty, Field, H2, Note, P, Pressy, Reveal, Sheet, Skeleton, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { Answer } from '../../api';
import { makeClientApi } from '../../api/client';
import { api } from '../../session';
import { guideScroll } from '../../guide-scroll';

/** The client slice's API, on the app's one api client (tokens, refresh and the offline answer are its job). */
export const cl = makeClientApi(api.call);

/** Load something on open and on a pull. `state` is 'loading', an error with its words, or the data. */
export function useLoad<T>(fn: () => Promise<Answer<T>>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<{ error: string; code: string } | null>(null);
  const alive = useRef(true);
  const load = useCallback(async () => { const r = await fn(); if (!alive.current) return; if (r.ok) { setData(r.data); setErr(null); } else setErr({ error: r.error, code: r.code }); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps);
  useEffect(() => { alive.current = true; Promise.resolve().then(load); return () => { alive.current = false; }; }, [load]);
  return { data, err, load };
}

/** Loading, then the error (offline, not found, refused) with a retry, then the page. */
export function Loaded<T>({ s, children }: { s: { data: T | null; err: { error: string; code: string } | null; load: () => Promise<void> }; children: (d: T) => ReactNode }) {
  if (s.data) return <>{children(s.data)}</>;
  if (s.err) return <Screen><Empty title={s.err.code === 'offline' ? 'You are offline' : s.err.code === 'not_found' ? 'Not found' : 'This did not load'} body={s.err.error} /><Button title="Try again" onPress={s.load} /></Screen>;
  return <Screen><Skeleton lines={5} /></Screen>;
}

/** One write: busy while it runs, the answer in words under the button. A refusal keeps what was typed. */
export function useAct() {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<Answer<T>>, onOk?: (d: T) => void | Promise<void>, okText?: (d: T) => string): Promise<boolean> => {
    setBusy(true); setMsg(null);
    const r = await fn();
    if (!r.ok) { setBusy(false); setMsg({ ok: false, text: r.error }); return false; }
    const text = okText ? okText(r.data) : (r.data as { message?: string }).message;
    setMsg(text ? { ok: true, text } : null); success();
    await onOk?.(r.data); setBusy(false);
    return true;
  }, []);
  return { busy, msg, run, say: (text: string) => setMsg({ ok: false, text }) };
}
export function Msg({ m }: { m: { ok: boolean; text: string } | null }) { return m ? <Note kind={m.ok ? 'ok' : 'bad'}>{m.text}</Note> : null; }

export function Form({ children }: { children: ReactNode }) {
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Screen>{children}</Screen></KeyboardAvoidingView>;
}

/** One choice from a few (radio rows), each at least 44 pt tall. */
export function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: Array<{ value: V; label: string }>; onChange: (v: V) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s }} accessibilityRole="radiogroup">
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      {options.map((o) => (
        <Pressy key={o.value} role="button" label={o.label} onPress={() => onChange(o.value)}>
          <View accessibilityState={{ selected: o.value === value }} style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: o.value === value ? c.ink : c.line, backgroundColor: o.value === value ? c.surface : c.card }}>
            <Text style={{ fontSize: type.body, color: c.text, fontWeight: o.value === value ? '700' : '400' }}>{o.label}</Text>
          </View>
        </Pressy>
      ))}
    </View>
  );
}
/** A tick box row (the site's checkbox and switch). */
export function Check({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Pressy role="button" label={typeof children === 'string' ? children : 'Option'} onPress={() => onChange(!on)}>
      <View accessibilityState={{ checked: on }} style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start', minHeight: HIT, paddingVertical: space.s }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: c.ink, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{on ? <Text style={{ color: c.onInk, fontWeight: '700' }}>{'✓'}</Text> : null}</View>
        <View style={{ flex: 1 }}>{typeof children === 'string' ? <P>{children}</P> : children}</View>
      </View>
    </Pressy>
  );
}
/** A section of a page with a heading, as the site's "section aria-labelledby" blocks. */
export function Section({ title, children }: { title?: string; children: ReactNode }) { return <View style={{ gap: space.s }}>{title ? <H2>{title}</H2> : null}{children}</View>; }
/** Label and value pairs (the site's dl). */
export function Facts({ rows }: { rows: Array<[string, string]> }) {
  const { c } = useTheme();
  return <View style={{ gap: space.s }}>{rows.map(([k, v]) => <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.l }}><Text style={{ flex: 1, fontSize: type.body, color: c.text2 }}>{k}</Text><Text style={{ flex: 1, textAlign: 'right', fontSize: type.body, fontWeight: '600', color: c.text }}>{v}</Text></View>)}</View>;
}
/** The site's progress bar of a job: one segment per step. */
export function Steps({ steps, at, names }: { steps: readonly string[]; at: number; names: Record<string, string> }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel={`Progress: ${names[steps[Math.max(at, 0)] ?? ''] ?? ''}`} style={{ flexDirection: 'row', gap: 4 }}>
      {steps.map((s, i) => <View key={s} accessibilityLabel={`${names[s] ?? s}${i <= at ? ', done' : ''}`} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= at ? c.ink : c.surface }} />)}
    </View>
  );
}

export type ListItem = { key: string; group: string; text: string; node: ReactNode; heading?: boolean };
/** A list with the pull-down actions: search, new and filter (spec: pull-down-actions). */
export function ListScreen({ items, groups, onNew, newLabel, onRefresh, header, empty }: { items: ListItem[]; groups: Array<{ id: string; label: string }>; onNew?: () => void; newLabel?: string; onRefresh: () => Promise<unknown>; header?: ReactNode; empty: ReactNode }) {
  const [q, setQ] = useState(''); const [showSearch, setShowSearch] = useState(false); const [group, setGroup] = useState('all'); const [sheet, setSheet] = useState(false);
  const shown = items.filter((i) => (group === 'all' || i.group === group) && (!q.trim() ? true : !i.heading && i.text.toLowerCase().includes(q.trim().toLowerCase())));
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<ListItem> renderScrollComponent={guideScroll}
        data={shown} keyExtractor={(i) => i.key} onRefresh={onRefresh} hasSearch onSearch={() => setShowSearch(true)}
        actions={[{ id: 'search', label: 'Search' }, ...(onNew ? [{ id: 'new', label: newLabel ?? 'New' }] : []), { id: 'filter', label: 'Filter' }]}
        onAction={(id) => { if (id === 'search') setShowSearch(true); else if (id === 'new') onNew?.(); else if (id === 'filter') setSheet(true); }}
        contentContainerStyle={{ padding: space.l, gap: space.m }}
        header={<View style={{ gap: space.m }}>{header}{showSearch ? <Field label="Search" value={q} onChangeText={setQ} autoFocus returnKeyType="search" /> : null}{group !== 'all' ? <Button kind="quiet" title={`Showing: ${groups.find((g) => g.id === group)?.label ?? ''}. Show all`} onPress={() => setGroup('all')} /> : null}</View>}
        renderItem={({ item, index }) => <Reveal i={index}>{item.node}</Reveal>}
        ListEmptyComponent={<View>{empty}</View>}
      />
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Show">
        {[{ id: 'all', label: 'Everything' }, ...groups].map((g) => <Button key={g.id} kind={g.id === group ? 'primary' : 'quiet'} title={g.label} onPress={() => { setGroup(g.id); setSheet(false); }} />)}
      </Sheet>
    </View>
  );
}

/** A tappable summary card: title and detail on the left, amount and status on the right. */
export function SummaryCard({ title, detail, right, onPress }: { title: string; detail?: string; right?: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
        <View style={{ flex: 1, gap: 2 }}><Text numberOfLines={2} style={{ fontSize: type.body, fontWeight: '700', color: c.text }}>{title}</Text>{detail ? <Text style={{ fontSize: type.small, color: c.text2 }}>{detail}</Text> : null}</View>
        {right ? <Text style={{ flexShrink: 1, textAlign: 'right', fontSize: type.small, fontWeight: '600', color: c.text }}>{right}</Text> : null}
      </View>
    </Card>
  );
}

/** Reload when this screen comes back into view (after signing, paying or closing a quote on the next screen). */
export function useReloadOnFocus(load: () => Promise<void>) {
  const nav = useNavigation();
  const first = useRef(true);
  useEffect(() => nav.addListener('focus', () => { if (first.current) { first.current = false; return; } load(); }), [nav, load]);
}
export const useBack = () => { const nav = useNavigation(); return () => { if (nav.canGoBack()) nav.goBack(); }; };
