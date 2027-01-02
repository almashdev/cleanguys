import { Linking, View } from 'react-native';
import { useState } from 'react';
import { space } from '@almash/kit/native-app/theme';
import { Button, Card, P } from '@almash/kit/native-app/ui';
import { CallTimes } from '../../ui/call-times';
import { Empty } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import type { CallDay } from '../../api/client';
import { ActForm, Go, Section, useOpen, useRead, type F } from './parts';

// Booked calls for staff: the card on a lead and on a company that is joining, the week on the schedule, and an Admin's hours (the site's
// src/features/meetings/StaffCalls.tsx).
interface Call { id: string; at: string; when: string; minutes: number; status: 'booked' | 'done' | 'missed' | 'cancelled'; topic: string | null; kind: 'lead' | 'crew'; who: string | null; page: string; phone: string; staff: string | null; mine: boolean; past: boolean; days?: CallDay[] }
export interface CallsOf { open: boolean; url: string | null; call: Call | null; past: Call[] }
interface Person { id: string; name: string; role: string; takes: string; hours: Record<string, [string, string]>; off: string[] }
const STATUS = { booked: 'Booked', done: 'Talked', missed: 'No answer', cancelled: 'Cancelled' } as const;
const DAYS: ReadonlyArray<[string, string]> = [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday']];
const TAKES: Record<string, string> = { lead: 'Clients', crew: 'Companies that want to join', both: 'Clients and companies' };

export function CallCard({ m, hidden, first, done, i }: { m: CallsOf | undefined; hidden: Record<string, string>; first: string; done: () => void; i: number }) {
  const [at, setAt] = useState('');
  const c = m?.call;
  if (!m || (!c && !m.open && !m.past.length)) return null;
  return (
    <Section title="Booked call" i={i}>
      {c ? <>
        <P>{`${c.when}, ${c.minutes} minutes · ${c.staff ?? 'nobody yet'}`}</P>
        <Button kind="quiet" title={phoneText(c.phone)} onPress={() => Linking.openURL(`tel:${c.phone}`)} />
        {c.topic ? <Card><P>{c.topic}</P></Card> : null}
        {c.past ? <><ActForm name="callDo" label="We talked" hidden={{ ...hidden, id: c.id, do: 'done' }} onDone={done} /><ActForm name="callDo" label="No answer" kind="quiet" hidden={{ ...hidden, id: c.id, do: 'missed' }} onDone={done} /></>
          : c.days?.length ? <View style={{ gap: space.m }}><CallTimes days={c.days} value={at} onChange={setAt} />{at ? <ActForm name="callDo" label="Move it and tell them" hidden={{ ...hidden, id: c.id, do: 'move', at }} onDone={() => { setAt(''); done(); }} /> : null}</View> : null}
        <ActForm name="callDo" label="Cancel the call" kind="quiet" hidden={{ ...hidden, id: c.id, do: 'cancel' }} onDone={done} fields={[{ k: 'reason', label: 'Reason (they read it)', max: 300, need: 'the reason' }]} />
      </> : m.open ? <><P quiet>{`Send ${first || 'them'} the link to choose a time. The call comes to you as a To do.`}</P><ActForm name="callDo" label="Email the link to book a call" kind="quiet" hidden={{ ...hidden, do: 'invite' }} onDone={done} /></> : null}
      {m.past.map((p) => <P key={p.id} quiet>{`${p.when} · ${STATUS[p.status]}${p.staff ? ` · ${p.staff}` : ''}`}</P>)}
    </Section>
  );
}

/** The calls of the week, and for an Admin the hours they can be booked in. */
export function CallsOnSchedule({ from, admin, i }: { from: string; admin: boolean; i: number }) {
  const open = useOpen(); const r = useRead<{ set: boolean; calls: Call[] }>('meetings', { from }); const w = r.data;
  if (!w || (!w.set && !admin)) return null;
  return (
    <>
      <Section title={`Booked calls (${w.calls.filter((c) => c.status === 'booked').length})`} i={i}>
        {w.calls.length ? w.calls.map((c) => <Go key={c.id} title={`${c.who ?? 'No name'} · ${c.when}`} detail={`${c.minutes} minutes · ${c.mine ? 'you' : c.staff ?? 'nobody yet'} · ${c.kind === 'lead' ? 'client' : 'company'}${c.status === 'booked' ? '' : ` · ${STATUS[c.status]}`}`} onPress={open(c.page) ?? (() => undefined)} />)
          : <Empty title={w.set ? 'No call is booked this week.' : 'Nobody takes booked calls yet. Set the hours of a person below: from then on clients and companies get the link to book.'} />}
      </Section>
      {admin ? <Hours i={i + 1} done={r.reload} /> : null}
    </>
  );
}
function Hours({ i, done }: { i: number; done: () => void }) {
  const r = useRead<{ people: Person[] }>('meeting_hours');
  if (!r.data) return null;
  return (
    <Section title="Call hours" i={i}>
      <P quiet>The times somebody can be booked for a call, in Toronto time. Empty days take no calls.</P>
      {r.data.people.map((p) => {
        const n = Object.keys(p.hours).length, takes = p.role === 'sales' ? ['lead'] : p.role === 'dispatch' ? ['crew'] : ['both', 'lead', 'crew'];
        const fields: F[] = [{ k: 'takes', label: 'Who can book', type: 'select', init: takes.includes(p.takes) ? p.takes : takes[0], options: takes.map((t) => [t, TAKES[t]!] as const) },
          ...DAYS.flatMap(([d, name]): F[] => [{ k: `from_${d}`, label: `${name} from`, type: 'time', init: p.hours[d]?.[0] ?? '' }, { k: `to_${d}`, label: `${name} to`, type: 'time', init: p.hours[d]?.[1] ?? '' }]),
          ...p.off.map((o): F => ({ k: `off_${o}`, label: `Day off: ${o}`, type: 'switch', init: true })), { k: 'off_from', label: 'Add days off from', type: 'date' }, { k: 'off_to', label: 'to', type: 'date' }];
        return <View key={p.id} style={{ gap: space.xs }}><P>{`${p.name} · ${n ? `${n} ${n === 1 ? 'day' : 'days'} a week, ${TAKES[p.takes]!.toLowerCase()}` : 'takes no calls'}`}</P>
          <ActForm key={JSON.stringify([p.takes, p.hours, p.off])} name="saveCallHours" label={`Save the hours of ${p.name.split(' ')[0]}`} kind="quiet" hidden={{ staff_id: p.id }} fields={fields} onDone={() => { r.reload(); done(); }} /></View>;
      })}
    </Section>
  );
}
