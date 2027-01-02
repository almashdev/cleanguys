import { useState } from 'react';
import { View } from 'react-native';
import { Button, Note, P, Photo } from '@almash/kit/native-app/ui';
import type { Answer } from '@almash/kit/native-app/api-core';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../api/staff';
import type { Statement } from '../api/crew';
import { openFile, type FileData } from '../open-file';
import { shortDay } from '../ui/month';

export const signed = (c: number) => (c < 0 ? `minus ${dollars(-c)}` : dollars(c));
export const monthName = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** One month of a crew company, the same for Finance and the company (the site's StatementLines). */
export function StatementLines({ s }: { s: Statement }) {
  return (
    <View style={{ gap: space.s }}>
      <P>{`Brought forward: ${signed(s.opening_cents)}`}</P>
      {s.lines.map((l, i) => <P key={i} quiet>{`${shortDay(l.day)} · ${l.label}: ${signed(l.cents)}${l.client_open ? '. The client has not paid CleanGuys for it yet' : ''}`}</P>)}
      <P>{`Carried forward: ${signed(s.closing_cents)}`}</P>
      {s.pending.length ? <><P>Finished and still being checked, not counted above</P>{s.pending.map((p, i) => <P key={i} quiet>{`${p.label}: ${dollars(p.cents)}`}</P>)}</> : null}
      {s.uncollected_cents > 0 ? <P quiet>{`${dollars(s.uncollected_cents)} of this pay is for jobs the client has not paid CleanGuys for yet.`}</P> : null}
      {s.note ? <P>{`Note: ${s.note}`}</P> : null}
    </View>
  );
}

/** A file the server sends: a picture shows here, a PDF opens in the phone's viewer. */
export function OpenFile({ label, get, alt }: { label: string; get: () => Promise<Answer<FileData>>; alt: string }) {
  const [busy, setBusy] = useState(false); const [bad, setBad] = useState<string | null>(null); const [img, setImg] = useState<string | null>(null);
  async function go() {
    setBusy(true); setBad(null);
    const r = await get();
    if (!r.ok) { setBusy(false); setBad(r.error); return; }
    const o = await openFile(r.data); setBusy(false); setImg(o.image); setBad(o.error);
  }
  return <View style={{ gap: space.s }}><Button kind="quiet" title={label} busy={busy} onPress={go} />{bad ? <Note kind="bad">{bad}</Note> : null}{img ? <Photo uri={img} alt={alt} /> : null}</View>;
}
