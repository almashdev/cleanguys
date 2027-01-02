// The building blocks of every staff screen, made only of kit components: one read per page (the site page's door
// read, refreshed every 30 seconds so lists update live), one form per site action (the fields kept on a refusal and the
// refusal shown in plain words beside the button), the status pills, tiles, filters and private photos.
import { useSavedFields } from '@almash/kit/native-app/useSavedFields';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, Switch, Text, View } from 'react-native';
import { dayClockTo } from '@almash/kit/time';
import { Done as Sent } from '@almash/kit/native-app/Done';
import { Badge, Button, Card, Field, H1, H2, Note, P, Photo, Pressy, Reveal, Skeleton, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { PullList } from '../../ui/pull-list';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { api } from '../../session';
import { words } from '../../api';
import { confirmed, createStaffApi, missing, pill, type Confirm, type Done, type Params, type StaffMe } from '../../api/staff';
import { matchLink } from '../../links';
import { useGo } from '../../nav';
import { allLinks, allScreens } from '../../slices';
import { GuideTarget } from '../../guide-target';
import { useReloadWhenShown, useShown } from '../../shown';
import { DateField, PickField, ScrollSheet, TimeField } from '../../ui/fields';
import { Picked } from '../../ui/pane';
import { Empty, LinkRow, type Tone } from '../../ui/rows';
import { Title, useFind } from '../../ui/title';

export const staff = createStaffApi(api.call);
export const when = (iso: string | null | undefined) => (iso ? dayClockTo(iso) : '');

let meCache: StaffMe | null = null;
/** The signed-in staff member (role, suspended); read once per app run, again after a sign-in. */
export function useMe(): StaffMe | null {
  const [me, setMe] = useState<StaffMe | null>(meCache);
  useEffect(() => { if (!meCache) staff.me().then((r) => { if (r.ok) { meCache = r.data; setMe(r.data); } }); }, []);
  return me;
}
export const forgetMe = () => { meCache = null; };

/** One of the site page's reads. Refreshes every 30 seconds while the app is open, and on demand. */
export function useRead<T>(name: string, params: Record<string, string | number> = {}) {
  const key = JSON.stringify(params);
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const live = useRef(true); const shown = useShown(); const seen = useRef(shown); seen.current = shown; // a page nobody looks at does not ask
  const load = useCallback(async () => {
    const r = await staff.read<T>(name, JSON.parse(key) as Record<string, string | number>);
    if (!live.current) return;
    if (r.ok) { setData(r.data); setError(null); } else setError(r.error);
    setLoading(false);
  }, [name, key]);
  useEffect(() => {
    live.current = true; setLoading(true); Promise.resolve().then(load);
    const t = setInterval(() => { if (AppState.currentState === 'active' && seen.current) load(); }, 30_000);
    return () => { live.current = false; clearInterval(t); };
  }, [load]);
  useReloadWhenShown(load);
  return { data, error, loading, reload: load };
}

/** A staff page: title, the line under it, then its sections; a skeleton while loading, the refusal or the offline line
 *  with a retry when the read failed. */
export function Page({ title, sub, loading, error, reload, children }: { title: string; sub?: string; loading?: boolean; error?: string | null; reload?: () => void; children?: ReactNode }) {
  return (
    <Screen onRefresh={reload}>
      <Title>{title}</Title>
      {sub ? <P quiet>{sub}</P> : null}
      {error ? <><Note kind="bad">{error}</Note>{reload ? <Button kind="quiet" title="Try again" onPress={reload} /> : null}</> : loading ? <Skeleton rows={4} height={92} /> : children}
    </Screen>
  );
}

/** A titled card (the site's Card), faded in by its place on the page. */
export function Section({ title, right, i = 0, children }: { title: string; right?: ReactNode; i?: number; children: ReactNode }) {
  return <Reveal i={i}><Card><View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}><View style={{ flexShrink: 1 }}><H2>{title}</H2></View>{right}</View>{children}</Card></Reveal>;
}

const GOOD = new Set(['won', 'accepted', 'sent', 'paid', 'succeeded', 'active', 'approved', 'complete', 'closed', 'on', 'posted', 'renewed']);
const BAD = new Set(['failed', 'lost', 'hot', 'cancelled', 'declined', 'suspended', 'needs_evidence', 'open']);
const WARN = new Set(['new', 'requested', 'queued', 'waiting', 'held', 'pending', 'draft', 'paused', 'applied', 'warm', 'renew it']);
/** A status as the site's pill: its words and a tone. */
export function Pill({ value }: { value: string }) { return <Badge kind={toneOf(value)}>{words(pill(value))}</Badge>; }
export const toneOf = (value: string): Tone => (GOOD.has(value) ? 'ok' : BAD.has(value) ? 'bad' : WARN.has(value) ? 'warn' : 'accent');

/** The site's tiles: a number and its label; a tile with `go` opens its page. */
export function Tiles({ items }: { items: Array<{ label: string; value: string | number; go?: () => void }> }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {items.map((t) => {
        const face = { flexGrow: 1, gap: space.xs, padding: space.l, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, backgroundColor: c.card };
        const say = <>{String(t.value).length > 7 ? <H2>{String(t.value)}</H2> : <H1>{String(t.value)}</H1>}<P quiet>{t.label}</P></>;
        // tiles of one row are as tall as the tallest of them
        return t.go ? <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={`${t.label}: ${t.value}`} onPress={t.go} style={({ pressed }) => ({ flexBasis: 150, flexGrow: 1, opacity: pressed ? 0.7 : 1 })}><View style={face}>{say}</View></Pressable>
          : <View key={t.label} style={{ flexBasis: 150, ...face }}>{say}</View>;
      })}
    </View>
  );
}

/** The site's filter links: one choice of several, the chosen one filled. */
export function Chips({ options, value, onChange, label }: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityLabel={label} accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {options.map(([k, l]) => (
        <Pressy key={k} role="tab" label={words(l)} onPress={() => onChange(k)}>
          <View style={{ paddingHorizontal: space.m, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: k === value ? c.ink : c.card }}>
            <Text style={{ color: k === value ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }}>{words(l)}</Text>
          </View>
        </Pressy>
      ))}
    </View>
  );
}

/** A list of a page's rows with the kit's pull actions: pull to refresh, a short pull shows the search, a long pull
 *  opens the filters. */
export function List<T>({ rows, render, keyOf, header, empty, onRefresh, filters, search, onSearch, bare }: {
  /** The rows draw their own cards. */ bare?: boolean;
  rows: T[]; render: (row: T, i: number) => ReactNode; keyOf: (row: T) => string; header?: ReactNode; empty: string; onRefresh: () => Promise<unknown> | void;
  filters?: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void }; search?: string; onSearch?: (q: string) => void;
}) {
  const [show, setShow] = useState(Boolean(search));
  const [q, setQ] = useState(search ?? '');
  // clearing the field sends at once, before the next draw: what was typed last is read from here
  const typed = useRef(q);
  const inBar = useFind(onSearch ? { placeholder: 'Search', value: q, onChange: (v) => { typed.current = v; setQ(v); }, onSubmit: () => onSearch(typed.current.trim()) } : null);
  const head = (
    <View style={{ padding: space.l, gap: space.m }}>
      {header}
      {onSearch && show && !inBar ? <Field label="Search" value={q} onChangeText={setQ} returnKeyType="search" enterKeyHint="search" onSubmitEditing={() => onSearch(q.trim())} autoCapitalize="none" /> : null}
      {filters ? <Chips label="Filter" {...filters} /> : null}
    </View>
  );
  return (
    <PullList<T>
      data={rows} keyExtractor={keyOf} header={head}
      renderItem={({ item, index }) => <View style={{ paddingHorizontal: space.l }}><Reveal i={index}><Picked id={keyOf(item)}>{bare ? render(item, index) : <Card>{render(item, index)}</Card>}</Picked></Reveal></View>}
      contentContainerStyle={{ gap: space.m }} keyboardShouldPersistTaps="handled"
      ListEmptyComponent={empty ? <View style={{ paddingHorizontal: space.l }}><Empty title={empty} /></View> : undefined}
      onRefresh={onRefresh} hasSearch={Boolean(onSearch) && !inBar} onSearch={() => setShow(true)}
      actions={(filters?.options ?? []).slice(0, 4).map(([id, label]) => ({ id, label }))}
      onAction={(id) => filters?.onChange(id)}
    />
  );
}

/** One field of an action form, as the site's form field: text, money, a whole number, a date, a time, several lines,
 *  a choice or a switch. `need` is the word listed beside the button while it is empty. */
export type F = { k: string; label: string; type?: 'text' | 'money' | 'int' | 'date' | 'time' | 'area' | 'select' | 'switch' | 'url' | 'email' | 'phone'; options?: ReadonlyArray<readonly [string, string]>; init?: string | boolean; need?: string; max?: number; placeholder?: string };

/** The fields of a form, each as the control its type asks for: a list opens a sheet, a day a calendar, a time a list. */
export function FormFields({ fields, values, set }: { fields: F[]; values: Record<string, string | boolean>; set: (k: string, v: string | boolean) => void }) {
  return (
    <>{fields.map((f) => {
      const val = values[f.k]; const text = String(val ?? '');
      if (f.type === 'select') return <Choice key={f.k} f={f} value={text} onChange={(v) => set(f.k, v)} />;
      if (f.type === 'switch') return <SwitchRow key={f.k} label={f.label} value={val === true} onChange={(v) => set(f.k, v)} />;
      if (f.type === 'date') return <DateField key={f.k} label={f.label} value={text} onChange={(v) => set(f.k, v)} optional={!f.need} />;
      if (f.type === 'time') return <TimeField key={f.k} label={f.label} value={text} onChange={(v) => set(f.k, v)} />;
      return <Field key={f.k} label={f.label} value={text} onChangeText={(t) => set(f.k, t)} maxLength={f.max ?? (f.type === 'area' ? 4000 : 300)} multiline={f.type === 'area'} placeholder={f.placeholder}
        keyboardType={f.type === 'money' ? 'decimal-pad' : f.type === 'int' ? 'number-pad' : f.type === 'url' ? 'url' : f.type === 'email' ? 'email-address' : f.type === 'phone' ? 'phone-pad' : undefined} autoCapitalize={f.type === 'url' || f.type === 'email' ? 'none' : 'sentences'} />;
    })}</>
  );
}
export const Choice = ({ f, value, onChange }: { f: F; value: string; onChange: (v: string) => void }) => <PickField label={f.label} value={value} options={(f.options ?? []).map(([v, l]) => [v, words(l)] as const)} onChange={onChange} />;

/** How an action form shows: a new entry's fields wait behind their button; the one or two fields of a saved value stay in
 *  sight and the button comes when they differ from what is saved. */
export function formLook(o: { fields: F[]; kind: 'primary' | 'quiet'; keep?: boolean; values: Record<string, string | boolean>; saved: Record<string, string | boolean> }) {
  const inline = o.kind === 'quiet' && Boolean(o.keep) && o.fields.length > 0 && o.fields.length <= 2;
  return { folds: o.kind === 'quiet' && o.fields.length > 0 && !inline, idle: inline && o.fields.every((f) => o.values[f.k] === o.saved[f.k]) };
}

/** A side action's form stays behind its own button until it is asked for, so a page reads as a page and not as a stack of
 *  forms. The main action of a page (kind primary) and a button with nothing to fill in are always open. */
export function Fold({ on, label, children }: { on: boolean; label: string; children: ReactNode }) {
  const { c } = useTheme(); const [open, setOpen] = useState(false);
  if (!on) return <>{children}</>;
  if (!open) return <Button kind="quiet" title={label.replace(/^Save\b/, 'Edit')} onPress={() => setOpen(true)} />;
  return <View style={{ gap: space.m, borderLeftWidth: 3, borderColor: c.accent, paddingLeft: space.m }}>{children}<Button kind="quiet" title="Close" onPress={() => setOpen(false)} /></View>;
}

const initOf = (fields: F[]) => Object.fromEntries(fields.map((f) => [f.k, f.init ?? (f.type === 'switch' ? false : f.type === 'select' ? (f.options?.[0]?.[0] ?? '') : '')]));

/** The confirm step of a money action: the server's words and amount, Confirm or Cancel. Confirm sends once (busy). */
export function ConfirmSheet({ ask, busy, onConfirm, onCancel }: { ask: Confirm | null; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <ScrollSheet open={ask !== null} onClose={onCancel} title="Check and confirm" close="Cancel" gap={space.m}>
      <P>{ask?.message ?? ''}</P>
      <Button title="Confirm" busy={busy} onPress={onConfirm} />
    </ScrollSheet>
  );
}

/** A site action as a native form: the hidden values, the fields, the button and the answer. A form that went through
 *  is cleared and `onDone` reloads the page; a refusal keeps what was typed. */
export function ActForm({ name, label, hidden = {}, fields = [], kind = 'primary', onDone, extra, guide, freeTimes, act = staff.act }: {
  name: string; label: string; guide?: string; hidden?: Record<string, string>; fields?: F[]; kind?: 'primary' | 'quiet'; onDone?: (d: Done) => void; extra?: () => Params;
  /** a schedule form: what names the job when a refusal asks for the nearest free times */ freeTimes?: Record<string, string>;
  /** a form that waits for its photos sends them its own way */ act?: typeof staff.act;
}) {
  const [values, setValues] = useState<Record<string, string | boolean>>(() => initOf(fields));
  useSavedFields(initOf(fields), setValues);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [free, setFree] = useState<Array<{ label: string; set: Record<string, string> }>>([]);
  const [ask, setAsk] = useState<{ c: Confirm; params: Params } | null>(null);
  const set = (k: string, v: string | boolean) => setValues((o) => ({ ...o, [k]: v }));
  const need = missing(fields.filter((f) => f.need).map((f) => [f.k, f.need!] as [string, string]), values);
  async function send(params: Params) {
    if (busy) return;
    setBusy(true); setMsg(null); setFree([]);
    const r = await act(name, params);
    setBusy(false);
    if (!r.ok) { setAsk(null); setMsg({ ok: false, text: r.error });
      if (freeTimes) { const f = await staff.read<typeof free>('job_free_times', { ...freeTimes, ...Object.fromEntries(['fleet_id', 'date', 'start', 'end'].map((k) => [k, String(params[k] ?? '')])) }); if (f.ok) setFree(f.data); }
      return;
    }
    // a money action asks first: the same fields are sent again only after Confirm
    if (r.data.confirm) { setAsk({ c: r.data.confirm, params }); return; }
    setAsk(null); success(); setMsg({ ok: true, text: r.data.message }); setValues(initOf(fields)); onDone?.(r.data);
  }
  async function go() {
    if (need.length) { setMsg({ ok: false, text: `Add ${need.join(' and ')}.` }); return; }
    await send({ ...hidden, ...values, ...(extra ? extra() : {}) });
  }
  const folds = kind === 'quiet' && fields.length > 0 && !guide;
  return (
    <Fold on={folds} label={label}><View style={{ gap: space.m }}>
      <FormFields fields={fields} values={values} set={set} />
      {guide ? <GuideTarget name={guide}><Button title={label} kind={kind} busy={busy} onPress={go} /></GuideTarget> : <Button title={label} kind={folds ? 'primary' : kind} busy={busy} onPress={go} />}
      {msg?.ok ? <Sent tap={false}>{msg.text}</Sent> : msg ? <Note kind="bad">{msg.text}</Note> : null}
      {free.length ? <><P quiet>Available instead. A tap fills the form; nothing is saved until you press the button.</P>{free.map((f) => <Button key={f.label} kind="quiet" title={f.label} onPress={() => { setValues((o) => ({ ...o, ...f.set })); setFree([]); setMsg(null); }} />)}</> : null}
      <ConfirmSheet ask={ask?.c ?? null} busy={busy} onCancel={() => setAsk(null)} onConfirm={() => { if (ask) send(confirmed(ask.params, ask.c) as Params); }} />
    </View></Fold>
  );
}

export function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
      <Text style={{ flex: 1, fontSize: type.body, color: c.text }}>{label}</Text>
      <Switch style={{ alignSelf: 'center' }} value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** Label and value, as the site's definition lists. */
export function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return <View style={{ gap: space.s }}>{rows.map(([k, val]) => <View key={k}><P quiet>{k}</P>{typeof val === 'string' ? <P>{val}</P> : val}</View>)}</View>;
}
export function Lines({ items }: { items: string[] }) { return <View style={{ gap: space.xs }}>{items.map((t, i) => <P key={i}>{t}</P>)}</View>; }

/** A private staff file (job photo, evidence, document): read through the staff API and shown here, never a site link. */
export function FilePhoto({ fileKey, alt }: { fileKey: string; alt: string }) {
  const [uri, setUri] = useState<string | null>(null); const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    staff.file(fileKey).then((r) => {
      if (!r.ok) setNote(r.error);
      else if (r.data.type.startsWith('image/')) setUri(`data:${r.data.type};base64,${r.data.data}`);
      else setNote(`${alt}: a PDF on file.`);
    });
  }, [fileKey, alt]);
  return note ? <P quiet>{note}</P> : <Photo uri={uri} alt={alt} />;
}

/** Opens a site path (a To-do's link, an activity's link, a menu entry) on its native screen, with its query as params.
 *  Null when no slice has a screen for it yet. */
export function useOpen() {
  const go = useGo();
  return (path: string | null | undefined): (() => void) | null => {
    if (!path) return null;
    const m = matchLink(path, allLinks);
    if (!m || !allScreens[m.screen]) return null;
    const q = Object.fromEntries((path.split('?')[1] ?? '').split('#')[0]!.split('&').filter(Boolean).map((x) => x.split('=').map(decodeURIComponent) as [string, string]));
    return () => go(m.screen, { ...q, ...m.params });
  };
}

/** A link to another staff screen; `status` shows as the site's pill under the words. */
export function Go({ title, detail, trailing, status, onPress }: { title: string; detail?: string; trailing?: string; status?: string; onPress: () => void }) {
  return <LinkRow title={title} detail={detail} trailing={trailing} status={status ? words(pill(status)) : undefined} tone={status ? toneOf(status) : undefined} onPress={onPress} />;
}

/** A list page: the title and line of the site page over a pull-actions list of its rows. */
export function ListPage<T>({ title, sub, read, rows, top, ...list }: { title: string; sub?: string; read: { error: string | null; loading: boolean; reload: () => Promise<unknown> | void }; rows: T[]; top?: ReactNode }
  & Omit<Parameters<typeof List<T>>[0], 'rows' | 'header' | 'onRefresh'>) {
  const header = (
    <View style={{ gap: space.m }}>
      <Title>{title}</Title>
      {sub ? <P quiet>{sub}</P> : null}
      {read.error ? <><Note kind="bad">{read.error}</Note><Button kind="quiet" title="Try again" onPress={read.reload} /></> : read.loading ? <Skeleton rows={4} height={84} /> : top}
    </View>
  );
  return <List<T> {...list} rows={read.error || read.loading ? [] : rows} header={header} onRefresh={read.reload} empty={read.error || read.loading ? '' : list.empty} />;
}
