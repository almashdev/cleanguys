import { useState } from 'react';
import { Linking, View } from 'react-native';
import * as Location from 'expo-location';
import { Button, Card, Field, H1, H2, Badge, Note, P, Photo, Reveal, Skeleton, success } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { space } from '@almash/kit/native-app/theme';
import { dayAt, mapsQuery, type FleetJob as Job } from '../../api/fleet';
import { words } from '../../api';
import type { ScreenProps } from '../../slice';
import { Problem, useLoad, when } from '../partners/hooks';
import { pickImage } from '../partners/media';
import { StatusBadge } from './JobRow';
import { fleet, useFleetCopy } from './data';
import { ScrollSheet } from '../../ui/fields';

const KINDS = [['before', 'Before'], ['in_progress', 'In progress'], ['after', 'After']] as const;
/** /fleet/jobs/[id]: the job's details, its next step, photos, time and messages with the admin. */
export function FleetJob({ params }: ScreenProps) {
  const id = params.id ?? ''; const { copy } = useFleetCopy();
  const { data: j, setData, err, code, loading, reload } = useLoad(() => fleet.job(id), [id]);
  const [busy, setBusy] = useState(false); const [note, setNote] = useState<{ kind: 'ok' | 'bad' | 'warn'; text: string } | null>(null);
  const [adding, setAdding] = useState<'before' | 'after' | null>(null); const [text, setText] = useState('');
  const patch = (f: (x: Job) => Job) => setData((x) => (x ? f(x) : x));

  async function advance(j: Job) {
    if (!j.next) return;
    setBusy(true); setNote(null);
    // the place is read once, at the press, and only if the person allowed it; without it the time is still recorded
    let gps: { lat: number; lng: number } | null = null;
    try { const p = await Location.requestForegroundPermissionsAsync(); if (p.granted) { const x = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); gps = { lat: x.coords.latitude, lng: x.coords.longitude }; } } catch { /* time only */ }
    const r = await fleet.advance(id, j.next.next, gps); setBusy(false);
    if (r.ok) { success(); reload(); } else setNote({ kind: 'bad', text: r.error });
  }
  async function add(from: 'camera' | 'library') {
    const kind = adding; setAdding(null); if (!kind) return;
    const pic = await pickImage(from); if (!pic.ok) { if (pic.message) setNote({ kind: 'bad', text: pic.message }); return; }
    setBusy(true); setNote({ kind: 'warn', text: 'Uploading...' });
    const r = await fleet.photo(id, kind, pic.base64); setBusy(false);
    if (r.ok) { success(); setNote(null); patch((x) => ({ ...x, photos: [...x.photos, r.data] })); reload(); } else setNote({ kind: 'bad', text: r.error });
  }
  async function send() {
    if (!text.trim()) return;
    const r = await fleet.message(id, text.trim());
    if (r.ok) { success(); setText(''); patch((x) => ({ ...x, messages: [...x.messages, r.data] })); } else setNote({ kind: 'bad', text: r.error });
  }
  return (
    <>
      <Screen onRefresh={reload}>
        <Problem err={err} code={code} retry={reload} />
        {j === null && loading ? <Skeleton lines={5} /> : null}
        {j ? (
          <>
            <H1>{words(j.service)}</H1>
            <P quiet>Job {j.job_number}</P>
            <StatusBadge status={j.status} />
            <Card>
              <H2>Job Details</H2>
              <P quiet>Service</P><P>{words(j.service)}</P>
              <P quiet>Date</P><P>{dayAt(j.date, j.time)}</P>
              <P quiet>Address</P>
              <P>{[j.address.line1, j.address.unit ? `Unit ${j.address.unit}` : '', j.address.city, [j.address.province, j.address.postal_code].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</P>
              <Button kind="quiet" title="Open in Maps" onPress={() => Linking.openURL(mapsQuery(j.address))} />
              {j.notes ? <><P quiet>Notes</P><P>{j.notes}</P></> : null}
              {j.access_notes ? <Note kind="warn">{`Getting in: ${j.access_notes}\nFor your crew only. It goes away when the job is done.`}</Note> : null}
            </Card>
            {j.next ? (
              <Card>
                <H2>Actions</H2>
                {j.blocked ? <Note kind="warn">{j.blocked}</Note> : null}
                <Button title={j.next.label} onPress={() => advance(j)} busy={busy} disabled={!!j.blocked} />
              </Card>
            ) : null}
            {note ? <Note kind={note.kind}>{note.text}</Note> : null}
            <Card>
              <H2>Photos</H2>
              {KINDS.map(([k, label]) => {
                const list = j.photos.filter((p) => p.photo_type === k);
                return (
                  <View key={k} style={{ gap: space.s }}>
                    <P quiet>{label} ({list.length})</P>
                    {k !== 'in_progress' ? <Button kind="quiet" title={`Add ${label.toLowerCase()} photo`} onPress={() => setAdding(k)} disabled={busy} /> : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                      {list.map((p) => <View key={p.id} style={{ width: '31%' }}><Photo uri={p.url} alt={`${label} photo of ${j.job_number}`} ratio={1} /></View>)}
                    </View>
                  </View>
                );
              })}
            </Card>
            {j.time_entries.length > 0 ? (
              <Card>
                <H2>Time Tracking</H2>
                {j.time_entries.map((t) => (
                  <View key={t.id} style={{ gap: 2 }}>
                    <P quiet>Clock in: {t.clock_in ? when(t.clock_in) : 'Not set'}</P>
                    <P quiet>Clock out: {t.clock_out ? when(t.clock_out) : 'Active'}</P>
                    {t.duration_mins ? <Badge kind="ok">{`${t.duration_mins} min`}</Badge> : null}
                  </View>
                ))}
              </Card>
            ) : null}
            <Card>
              <H2>Messages</H2>
              {j.messages.length === 0 ? <Empty title={copy?.copy.noMessages ?? 'No messages'} /> : j.messages.map((m, i) => <Reveal key={m.id} i={i}><Card><P quiet>{words(m.sender_type)}</P><P>{m.message}</P></Card></Reveal>)}
              <Field label="Message" value={text} onChangeText={setText} placeholder={copy?.copy.messagePlaceholder ?? 'Message admin...'} multiline maxLength={2000} />
              <Button title="Send" onPress={send} disabled={!text.trim()} />
            </Card>
          </>
        ) : null}
      </Screen>
      <ScrollSheet gap={space.m} open={adding !== null} onClose={() => setAdding(null)} title={adding === 'before' ? 'Add a before photo' : 'Add an after photo'}>
        <Button title="Take a photo" onPress={() => add('camera')} />
        <Button kind="quiet" title="Choose from your photos" onPress={() => add('library')} />
      </ScrollSheet>
    </>
  );
}
