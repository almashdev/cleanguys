// The building blocks of the Admin screens. Pages, sections, pills, tiles and lists are the staff portal's (one look for
// every staff page); here are only the Admin calls: one read per page (refreshed every 30 seconds, so lists update live)
// and one form per site action (fields kept on a refusal, the refusal shown in plain words beside the button).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button, Field, Note, success } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { api } from '../../session';
import { createAdminApi, type AdminParams } from '../../api/admin';
import { confirmed, missing, type Confirm } from '../../api/staff';
import { Choice, ConfirmSheet, SwitchRow, type F } from '../staff/parts';

export const admin = createAdminApi(api.call);
/** The words of a page, as the server sends them with its data (src/features/admin/copy.ts in the site). */
export type Copy = Record<string, string> & { cols?: Record<string, string>; itemCols?: Record<string, string>; sections?: Record<string, string> };

/** One of the Admin page's reads. Refreshes every 30 seconds while the app is open, and on demand. */
export function useAdminRead<T>(name: string, params: Record<string, string> = {}) {
  const key = JSON.stringify(params);
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const live = useRef(true);
  const load = useCallback(async () => {
    const r = await admin.read<T>(name, JSON.parse(key) as Record<string, string>);
    if (!live.current) return;
    if (r.ok) { setData(r.data); setError(null); } else setError(r.error);
    setLoading(false);
  }, [name, key]);
  useEffect(() => {
    live.current = true; setLoading(true); Promise.resolve().then(load);
    const t = setInterval(() => { if (AppState.currentState === 'active') load(); }, 30_000);
    return () => { live.current = false; clearInterval(t); };
  }, [load]);
  return { data, error, loading, reload: load };
}

const initOf = (fields: F[]) => Object.fromEntries(fields.map((f) => [f.k, f.init ?? (f.type === 'switch' ? false : f.type === 'select' ? (f.options?.[0]?.[0] ?? '') : '')]));

/** A site action as a native form: hidden values, fields, the button and the answer. A form that went through keeps its
 *  values when `keep` (an edit form showing the saved values) or is cleared, and `onDone` reloads the page. */
export function AdminForm({ name, label, hidden = {}, fields = [], kind = 'primary', onDone, keep, extra }: {
  name: string; label: string; hidden?: Record<string, string>; fields?: F[]; kind?: 'primary' | 'quiet'; onDone?: () => void; keep?: boolean; extra?: () => AdminParams | null;
}) {
  const [values, setValues] = useState<Record<string, string | boolean>>(() => initOf(fields));
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState<{ c: Confirm; params: AdminParams } | null>(null);
  const set = (k: string, v: string | boolean) => setValues((o) => ({ ...o, [k]: v }));
  const need = missing(fields.filter((f) => f.need).map((f) => [f.k, f.need!] as [string, string]), values);
  async function send(params: AdminParams) {
    if (busy) return;
    setBusy(true); setMsg(null);
    const r = await admin.act(name, params);
    setBusy(false);
    if (!r.ok) { setAsk(null); setMsg({ ok: false, text: r.error }); return; }
    // a payout action asks first: the same fields are sent again only after Confirm
    if (r.data.confirm) { setAsk({ c: r.data.confirm, params }); return; }
    setAsk(null); success(); setMsg({ ok: true, text: r.data.message }); if (!keep) setValues(initOf(fields)); onDone?.();
  }
  async function go() {
    if (need.length) { setMsg({ ok: false, text: `Add ${need.join(' and ')}.` }); return; }
    const more = extra ? extra() : {};
    if (more === null) return;
    await send({ ...hidden, ...values, ...more });
  }
  return (
    <View style={{ gap: space.m }}>
      {fields.map((f) => {
        const val = values[f.k];
        if (f.type === 'select') return <Choice key={f.k} f={f} value={String(val)} onChange={(v) => set(f.k, v)} />;
        if (f.type === 'switch') return <SwitchRow key={f.k} label={f.label} value={val === true} onChange={(v) => set(f.k, v)} />;
        return <Field key={f.k} label={f.label} value={String(val ?? '')} onChangeText={(t) => set(f.k, t)} maxLength={f.max ?? (f.type === 'area' ? 4000 : 300)}
          multiline={f.type === 'area'} placeholder={f.placeholder}
          keyboardType={f.type === 'money' ? 'decimal-pad' : f.type === 'int' ? 'number-pad' : f.type === 'url' ? 'url' : 'default'}
          autoCapitalize={f.type === 'url' ? 'none' : 'sentences'} />;
      })}
      <Button title={label} kind={kind} busy={busy} onPress={go} />
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      <ConfirmSheet ask={ask?.c ?? null} busy={busy} onCancel={() => setAsk(null)} onConfirm={() => { if (ask) send(confirmed(ask.params, ask.c)); }} />
    </View>
  );
}
