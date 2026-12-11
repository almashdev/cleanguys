// Building blocks of the staff pages in this slice, made of the kit and the staff slice's parts: one read per page that
// refreshes by itself while the page is on screen, one form per site action (fields kept on a refusal, the refusal in
// plain words beside the button), and the guide's blocks.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { Button, Card, Field, H2, Note, P, Row, success } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { api } from '../../session';
import { createStaffOpsApi, type Copy, type Done, type FileData, type Vals } from '../../api/staff-ops';
import { guideBlocks, type GuideBlock, type Run } from '../../api/crew-guide';
import { missing } from '../../api/staff';
import { Choice, SwitchRow, type F } from '../staff/parts';

export const ops = createStaffOpsApi(api.call);
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string };
/** The site's address: the academy's pictures are files of the site, shown inside the screen. */
export const SITE = new URL(extra.apiBase ?? 'https://cleanguys.ca/api/m/v1').origin;

/** One of the site page's reads. It runs again every `every` seconds while the screen is open and the app is in front
 *  (the live pages), and on demand. Params are fixed per call: change the `params` object's content to read again. */
export function useOps<T, C = Copy>(name: string, params: Record<string, string> = {}, every = 15, enabled = true) {
  const key = JSON.stringify(params);
  const focused = useIsFocused();
  const [data, setData] = useState<T | null>(null); const [copy, setCopy] = useState<C>({} as C); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(enabled);
  const live = useRef(true);
  const load = useCallback(async () => {
    const r = await ops.read<T, C>(name, JSON.parse(key) as Record<string, string>);
    if (!live.current) return;
    if (r.ok) { setData(r.data.data); setCopy(r.data.copy); setError(null); } else setError(r.error);
    setLoading(false);
  }, [name, key]);
  useEffect(() => {
    live.current = true;
    if (!enabled) { setLoading(false); return () => { live.current = false; }; }
    setLoading(true); Promise.resolve().then(load);
    const t = focused && every > 0 ? setInterval(() => { if (AppState.currentState === 'active') load(); }, every * 1000) : null;
    return () => { live.current = false; if (t) clearInterval(t); };
  }, [load, every, focused, enabled]);
  return { data, copy, error, loading, reload: load };
}

/** A site action as a native form: the hidden values, the fields, the button and the answer. A form that went through is
 *  cleared and `onDone` reloads the page; a refusal keeps what was typed. */
export function OpsForm({ name, label, hidden = {}, fields = [], kind = 'primary', onDone, keep }: {
  name: string; label: string; hidden?: Vals; fields?: F[]; kind?: 'primary' | 'quiet'; onDone?: (d: Done) => void; keep?: boolean;
}) {
  const start = () => Object.fromEntries(fields.map((f) => [f.k, f.init ?? (f.type === 'switch' ? false : f.type === 'select' ? (f.options?.[0]?.[0] ?? '') : '')])) as Record<string, string | boolean>;
  const [values, setValues] = useState(start);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: string, v: string | boolean) => setValues((o) => ({ ...o, [k]: v }));
  const need = missing(fields.filter((f) => f.need).map((f) => [f.k, f.need!] as [string, string]), values);
  async function go() {
    if (need.length) { setMsg({ ok: false, text: `Add ${need.join(' and ')}.` }); return; }
    setBusy(true); setMsg(null);
    const r = await ops.act(name, { ...hidden, ...values });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    success(); setMsg({ ok: true, text: r.data.message }); if (!keep) setValues(start()); onDone?.(r.data);
  }
  return (
    <View style={{ gap: space.m }}>
      {fields.map((f) => {
        const val = values[f.k];
        if (f.type === 'select') return <Choice key={f.k} f={f} value={String(val)} onChange={(v) => set(f.k, v)} />;
        if (f.type === 'switch') return <SwitchRow key={f.k} label={f.label} value={val === true} onChange={(v) => set(f.k, v)} />;
        return <Field key={f.k} label={f.label} value={String(val ?? '')} onChangeText={(t) => set(f.k, t)} maxLength={f.max ?? (f.type === 'area' ? 4000 : 300)} multiline={f.type === 'area'}
          placeholder={f.placeholder ?? (f.type === 'date' ? 'YYYY-MM-DD' : undefined)} keyboardType={f.type === 'int' ? 'number-pad' : f.type === 'date' ? 'numbers-and-punctuation' : 'default'} autoCapitalize="sentences" />;
      })}
      <Button title={label} kind={kind} busy={busy} onPress={go} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
    </View>
  );
}

/** A line of the guide: runs of plain, bold and italic words. */
function Runs({ runs, quiet }: { runs: Run[]; quiet?: boolean }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: type.body, lineHeight: 22, color: quiet ? c.text2 : c.text }}>{runs.map((r, i) => <Text key={i} style={{ fontWeight: r.bold ? '700' : '400', fontStyle: r.italic ? 'italic' : 'normal', color: r.code ? c.ink : undefined }}>{r.text}</Text>)}</Text>;
}
const plain = (r: Run[]) => r.map((x) => x.text).join('');
function Block({ b }: { b: GuideBlock }) {
  switch (b.t) {
    case 'h3': return <H2>{plain(b.runs)}</H2>;
    case 'p': return <Runs runs={b.runs} />;
    case 'ul': return <>{b.items.map((it, i) => <Runs key={i} runs={[{ text: '• ' }, ...it]} />)}</>;
    case 'ol': return <>{b.items.map((it, i) => <Runs key={i} runs={[{ text: `${i + 1}. `, bold: true }, ...it]} />)}</>;
    case 'box': return <Card>{b.label ? <P>{b.label}</P> : null}<Runs runs={b.runs} quiet={!b.warn} /></Card>;
    case 'flow': return <>{b.items.map((x) => <Row key={x.n} title={`${x.n}. ${plain(x.title)}`} detail={plain(x.text)} />)}</>;
    case 'table': return <>{b.rows.map((r, i) => <Card key={i}>{r.map((cell, k) => <Runs key={k} runs={cell} quiet={k > 0} />)}</Card>)}</>;
  }
}
/** One guide section's HTML, drawn natively. */
export function GuideBody({ html }: { html: string }) { return <View style={{ gap: space.s }}>{guideBlocks(html).map((b, i) => <Block key={i} b={b} />)}</View>; }

/** A file the server sent as base64: an image comes back as a data address to show here; anything else (a PDF) is saved to
 *  the cache and handed to the phone's own viewer. Returns words to show when it failed. */
export async function openFile(f: FileData): Promise<{ image: string | null; error: string | null }> {
  if (f.type.startsWith('image/')) return { image: `data:${f.type};base64,${f.data}`, error: null };
  try {
    const file = new File(Paths.cache, f.name.replace(/[^A-Za-z0-9._-]/g, '-'));
    if (file.exists) file.delete();
    file.create(); file.write(Uint8Array.from(atob(f.data), (ch) => ch.charCodeAt(0)));
    if (!(await Sharing.isAvailableAsync())) return { image: null, error: 'This phone cannot open a PDF from here.' };
    await Sharing.shareAsync(file.uri, { mimeType: f.type, dialogTitle: f.name });
    return { image: null, error: null };
  } catch { return { image: null, error: 'The file could not be opened. Check your signal and try again.' }; }
}

/** A PDF or photo file chosen from the phone as base64, at most 8 MB; null when the person cancels, words when refused. */
export async function chooseDoc(): Promise<{ data: string } | { error: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'application/pdf'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > 8_000_000) return { error: 'Choose a smaller file. The app sends up to 8 MB.' };
  const blob = await (await fetch(a.uri)).blob();
  const data = await new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1] ?? ''); f.onerror = () => rej(new Error('read')); f.readAsDataURL(blob); });
  return data ? { data } : { error: 'That file could not be read. Try again.' };
}

/** A phone call or another app's link (WhatsApp invite): the phone opens it. */
export const openExternal = (url: string) => { Linking.openURL(url).catch(() => {}); };
