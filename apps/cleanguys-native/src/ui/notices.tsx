import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Done } from '@almash/kit/native-app/Done';
import { Button, Card, H2, Note, P, success } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { Answer } from '@almash/kit/native-app/api-core';
import { toSave, waysOf, type NoticeChoice, type NoticePage, type NoticeSave } from '../api/notices';
import { SwitchRow } from '../screens/staff/parts';
import { PickField } from './fields';

/** What we send you (the site's card with the same name): every kind with its channels and one Save. `again` reads it anew after a change elsewhere on the page. */
export function NoticeCard({ load, save, again }: { load: () => Promise<Answer<NoticePage>>; save: (c: NoticeSave[]) => Promise<Answer<NoticePage>>; again?: unknown }) {
  const [p, setP] = useState<NoticePage | null>(null); const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const f = useRef(load); f.current = load;
  const read = async () => { const r = await f.current(); if (r.ok) { setP(r.data); setErr(null); } else setErr(r.error); };
  useEffect(() => { Promise.resolve().then(read); }, [again]);
  if (!p) return err ? <Card><Note kind="bad">{err}</Note><Button kind="quiet" title="Try again" onPress={read} /></Card> : null;
  const { copy } = p;
  const set = (kind: string, c: Partial<NoticeChoice>) => { setSaid(null); setP({ ...p, choices: p.choices.map((x) => (x.kind === kind ? { ...x, ...c } : x)) }); };
  async function send() {
    setBusy(true); setSaid(null); const r = await save(toSave(p!.choices)); setBusy(false);
    if (r.ok) { success(); setP(r.data); setSaid({ ok: true, text: r.data.copy.saved }); } else setSaid({ ok: false, text: r.error });
  }
  return (
    <Card>
      <H2>{copy.title}</H2>
      <P quiet>{copy.intro}</P>
      {p.choices.map((c) => (
        <View key={c.kind} style={{ gap: space.s, marginTop: space.m }}>
          <P>{c.label}</P><P quiet>{c.about}</P>
          {c.email ? <PickField label={`${copy.email}: ${c.label}`} value={c.email} options={waysOf(c, copy)} onChange={(v) => set(c.kind, { email: v as NoticeChoice['email'] })} /> : <P quiet>{copy.always}</P>}
          {c.text === null ? null : <SwitchRow label={copy.text} value={c.text} onChange={(v) => set(c.kind, { text: v })} />}
          {c.push === null ? null : <SwitchRow label={copy.push} value={c.push} onChange={(v) => set(c.kind, { push: v })} />}
        </View>))}
      {copy.textsOff && p.choices.every((c) => c.text === null) ? <P quiet>{copy.textsOff}</P> : null}
      {said ? (said.ok ? <Done tap={false}>{said.text}</Done> : <Note kind="bad">{said.text}</Note>) : null}
      <Button title={copy.save} busy={busy} onPress={send} />
    </Card>
  );
}
