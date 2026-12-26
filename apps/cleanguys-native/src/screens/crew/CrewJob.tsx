import { useState } from 'react';
import { Linking, View } from 'react-native';
import * as Location from 'expo-location';
import { Badge, Button, Card, Field, H2, Note, P, Photo, Reveal } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { money, words } from '../../api';
import { ISSUE_KINDS, longDay, NEXT_STATUS, OPEN_STATUSES, directions, photosToAdd, when, type JobPage } from '../../api/crew';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { jobPhotos, stepLater, useArrived } from '../../uploads';
import { usePrivatePhoto } from './files';
import { writeOrKeep, useWaiting } from './offline';
import { crewApi, Missing, PageList, Pick, Result, Tick, useAct, useLoad, Waiting } from './parts';
import { Flag, upper, WeatherSource } from '../../ui/flag';
import { phoneText } from '../../ui/phone';
import { useGo } from '../../nav';
import { slot } from '../../ui/month';
import { Title } from '../../ui/title';
import { Ready } from '../../ui/ready';

function PrivatePhoto({ k, alt }: { k: string; alt: string }) {
  const p = usePrivatePhoto(k);
  return <><Photo uri={p.uri} alt={alt} ratio={4 / 3} />{p.failed ? <Note kind="warn">This photo could not be shown here. It is saved.</Note> : null}</>;
}

/** One job (/subcontractor/jobs/[id]): an offer to answer, or the job's day: address, status, clock, notes, checklist, photos, problems. */
export function CrewJob({ id }: { id: string }) {
  const go = useGo();
  const { data, err, offline, reload } = useLoad(() => crewApi.job(id));
  const a = useAct(); const q = useWaiting(); useArrived(id, reload);
  const [reason, setReason] = useState(''); const [note, setNote] = useState(''); const [kind, setKind] = useState('access'); const [what, setWhat] = useState('');
  const [ticked, setTicked] = useState<Record<string, boolean> | null>(null); const [kept, setKept] = useState<string | null>(null);
  if (!data) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const { job: j, copy: c } = data as JobPage;
  const open = OPEN_STATUSES.includes(j.status);
  const tick = ticked ?? j.ticked ?? {};

  const status = async (to: 'en_route' | 'in_progress' | 'completed', label: string) => {
    // Job done with photos still on their way: it goes by itself after them, and the crew goes on
    const later = to === 'completed' ? stepLater('crew', { id, number: j.job_number, status: to }) : null;
    if (later) return setKept(later);
    const r = await writeOrKeep({ job: id, kind: 'status', value: to, lat: null, lng: null });
    if (r.ok) { setKept(r.kept ? `${label}: saved on this phone. It is sent when the signal is back.` : null); if (!r.kept) await reload(); } else setKept(r.error);
  };
  const clock = async (action: 'in' | 'out') => {
    let lat: number | null = null, lng: number | null = null;
    // the place is read once, at the press, and only if the person allowed it; without it the clock still records the time
    try { const p = await Location.requestForegroundPermissionsAsync(); if (p.granted) { const x = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); lat = x.coords.latitude; lng = x.coords.longitude; } } catch { /* time only */ }
    const r = await writeOrKeep({ job: id, kind: 'clock', value: action, lat, lng });
    if (r.ok) { setKept(r.kept ? 'Saved on this phone. It is sent when the signal is back.' : action === 'in' ? 'Clocked in.' : 'Clocked out.'); if (!r.kept) await reload(); } else setKept(r.error);
  };

  const items: React.ReactNode[] = [<Title key="t">{`${j.service} on ${longDay(j.date)}`}</Title>, <P key="s" quiet>{c.sub}</P>];
  if (!j.mine) {
    items.push(
      <Card key="offer"><H2>{c.offerTitle ?? ''}</H2>
        <P>Payout {money(j.offer_payout_cents ?? 0)} · {c.offerMode} · open until {when(j.expires_at)}</P><P quiet>{c.offerAddress}</P>
        {j.checklist.length ? <><P>{c.needs}</P>{j.checklist.map((x, i) => <P key={i} quiet>{x}</P>)}</> : null}
        <Button title={c.accept ?? ''} busy={a.busy === 'accept'} onPress={() => a.run('accept', () => crewApi.reply(j.offer_id!, 'accept', ''), reload)} />
        <Field label="Why (optional)" value={reason} onChangeText={setReason} maxLength={300} />
        <Button kind="quiet" title={c.decline ?? ''} busy={a.busy === 'decline'} onPress={() => a.run('decline', () => crewApi.reply(j.offer_id!, 'decline', reason), () => go('CrewJobs'))} />
        <Result ok={a.ok} bad={a.bad} />
      </Card>);
    return <PageList items={items} onRefresh={reload} />;
  }
  const next = NEXT_STATUS[j.status] ?? []; const missing = photosToAdd(j);
  if (j.ready) items.push(<Ready key="ready" lines={j.ready} what="this job" open={(href) => (href === '/subcontractor/onboarding' ? () => go('CrewOnboarding') : null)} />);
  items.push(
    <Card key="where"><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}><H2>{c.whereTitle ?? ''}</H2><Badge>{words(j.status)}</Badge></View>
      <P>Address: {j.address || j.city}</P>
      <P>Arrive: {longDay(j.date)}{j.start ? `, ${slot(j.start, j.end)}` : ''}</P>
      {j.payout_cents ? <P>Payout: {money(j.payout_cents)}</P> : null}
      {j.client ? <P>Client: {j.client}</P> : null}
      {j.client_phone ? <Button kind="quiet" title={`Call ${phoneText(j.client_phone)}`} onPress={() => Linking.openURL(`tel:${j.client_phone}`)} /> : null}
      {j.alt_contact ? <><P>Lets you in: {j.alt_contact.name}</P>{j.alt_contact.phone ? <Button kind="quiet" title={`Call ${phoneText(j.alt_contact.phone)}`} onPress={() => Linking.openURL(`tel:${j.alt_contact!.phone}`)} /> : null}</> : null}
      {(j.lines ?? []).map((l, i) => <P key={i} quiet>{l.label} x {l.quantity}</P>)}
      {j.notes ? <P quiet>{j.notes}</P> : null}
      {j.access_notes ? <Flag title="Getting in"><P>{j.access_notes}</P><P quiet>For your crew only. It goes away when the job is done.</P></Flag> : null}
      {j.weather ? <Flag title="Weather on the day"><P>{`${upper(j.weather.why)}. Dispatch see this too. Not safe to work? Tell them below.`}</P><WeatherSource /></Flag> : null}
      {j.address ? <Button kind="quiet" title="Directions" onPress={() => Linking.openURL(directions([j.address]))} /> : null}
      {open ? next.map(([to, label], i) => <Button key={to} kind={i === 0 ? 'primary' : 'quiet'} title={label} onPress={() => status(to, label)} />) : null}
      {j.status === 'in_progress' ? <P quiet>{c.doneNeeds}</P> : null}
      {kept ? <Note kind="warn">{kept}</Note> : null}
      {q.waiting ? <Note kind="warn">{q.waiting} {q.waiting === 1 ? 'change waits' : 'changes wait'} for a signal.</Note> : null}
    </Card>,
    <Card key="clock"><H2>{c.clockTitle ?? ''}</H2>
      <P>{j.clocked_in ? `Clocked in at ${when(j.clocked_in)}.` : c.minutes ? c.minutes : c.clockNone}</P>
      {open ? <Button kind="quiet" title={j.clocked_in ? 'Clock out' : 'Clock in'} onPress={() => clock(j.clocked_in ? 'out' : 'in')} /> : null}
      {(j.job_notes ?? []).map((n, i) => <Reveal key={i} i={i}><P quiet>{n.from === 'you' ? 'You' : 'Dispatch'} · {when(n.at)}</P><P>{n.body}</P></Reveal>)}
      <Field label={c.noteLabel ?? ''} value={note} onChangeText={setNote} multiline maxLength={2000} />
      <Missing list={note.trim().length < 2 ? ['a note'] : []} />
      <Button kind="quiet" title={c.noteSend ?? ''} disabled={note.trim().length < 2} busy={a.busy === 'note'} onPress={() => a.run('note', () => crewApi.note(id, note.trim()), async () => { setNote(''); await reload(); })} />
    </Card>,
    <Card key="check"><H2>{c.checklistTitle ?? ''}</H2>
      {j.checklist.length === 0 ? <P quiet>{c.checklistEmpty}</P> : open
        ? <>{j.checklist.map((x, i) => <Tick key={i} label={x} on={!!tick[String(i)]} onChange={(v) => setTicked({ ...tick, [String(i)]: v })} />)}
          <Button kind="quiet" title={c.checklistSave ?? ''} busy={a.busy === 'check'} onPress={() => a.run('check', () => crewApi.checklist(id, Object.entries(tick).filter(([, v]) => v).map(([k]) => k)), reload)} /></>
        : j.checklist.map((x, i) => <P key={i} quiet>{tick[String(i)] ? 'Done: ' : 'Not ticked: '}{x}</P>)}
    </Card>,
    <Card key="photos"><H2>{`Photos (${(j.photos ?? []).length})`}</H2>
      {(j.photos ?? []).length ? (j.photos ?? []).map((p, i) => <View key={p.id} style={{ gap: space.xs }}><PrivatePhoto k={p.key} alt={`${p.kind} photo ${i + 1}`} /><P quiet>{words(p.kind)}</P></View>) : <P quiet>{c.photosEmpty}</P>}
      {!open && missing.length ? <Note kind="warn">{`${missing.length > 1 ? 'The before and after photos are' : `The ${missing[0]} photo is`} missing. Add ${missing.length > 1 ? 'them' : 'it'} from your phone.`}</Note> : null}
      {missing.map((k) => <MultiPhoto key={k} {...jobPhotos('crew', id, k, (j.photos ?? []).filter((p) => p.kind === k).length)} />)}
    </Card>,
    <Card key="issue"><H2>{c.issueTitle ?? ''}</H2>
      {(j.issues ?? []).map((i) => <View key={i.id}><P>{words(i.kind)} · {when(i.created_at)} · {words(i.status)}</P><P quiet>{i.body}</P>{i.answer ? <P>Dispatch: {i.answer}</P> : null}</View>)}
      <Pick label="About" value={kind} options={ISSUE_KINDS} onChange={setKind} />
      <Field label="What happened" value={what} onChangeText={setWhat} multiline maxLength={2000} />
      <Missing list={what.trim().length < 5 ? ['what happened'] : []} />
      <Button kind="quiet" title={c.issueSend ?? ''} disabled={what.trim().length < 5} busy={a.busy === 'issue'} onPress={() => a.run('issue', () => crewApi.issue(id, kind, what.trim()), async () => { setWhat(''); await reload(); })} />
    </Card>,
    <Result key="r" ok={a.ok} bad={a.bad} />);
  return <PageList items={items} onRefresh={reload} />;
}
