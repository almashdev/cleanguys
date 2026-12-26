import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Done } from '@almash/kit/native-app/Done';
import { Button, Field, Note, P, Photo, success } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import type { ScreenProps } from '../../slice';
import { words } from '../../api';
import { longDay } from '../../api/staff';
import { cad, jobRef, spaced } from '../../api/admin';
import { Choice, Facts, Page, Pill, Section, when } from '../staff/parts';
import { AdminForm, admin, useAdminRead, type Copy } from './parts';
import { slot } from '../../ui/month';

// The site's /admin/jobs/[id]: the job's details, the Admin controls (status, crew, internal notes; an invoice once it is
// completed), photos, line items, time entries and the message thread.
interface Data {
  job: Record<string, unknown> & { id: string; job_number: string | null; status: string; service_type: string; customer_email: string; fleet_id: string | null; internal_notes: string | null; service_address: Record<string, string> | null };
  fleets: Array<{ id: string; name: string }>; photos: Array<{ id: string; url: string; photo_type: string }>;
  messages: Array<{ id: string; sender_type: string; sender_email: string; message: string }>;
  timeEntries: Array<{ id: string; clock_in: string | null; clock_out: string | null; duration_mins: number | null }>;
  items: Array<{ id: string; description: string; quantity: number; unit_price_cad: number; total_cad: number }>;
  statuses: string[]; copy: Copy;
}
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

function Controls({ d, reload }: { d: Data; reload: () => void }) {
  const C = d.copy; const j = d.job;
  const [status, setStatus] = useState(j.status); const [fleet, setFleet] = useState(j.fleet_id ?? ''); const [notes, setNotes] = useState(j.internal_notes ?? '');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { setStatus(j.status); setFleet(j.fleet_id ?? ''); setNotes(j.internal_notes ?? ''); }, [j.status, j.fleet_id, j.internal_notes]);
  async function save() {
    setBusy(true); setMsg(null);
    const r = await admin.act('jobSave', { job_id: j.id, status, fleet_id: fleet, internal_notes: notes });
    setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    success(); setMsg({ ok: true, text: r.data.message }); reload();
  }
  return (
    <View style={{ gap: space.m }}>
      <Choice f={{ k: 'status', label: C.status, options: d.statuses.map((x) => [x, spaced(x)] as const) }} value={status} onChange={setStatus} />
      <Choice f={{ k: 'fleet', label: C.fleet, options: [['', C.unassigned] as const, ...d.fleets.map((f) => [f.id, f.name] as const)] }} value={fleet} onChange={setFleet} />
      <Field label={C.internalNotes} value={notes} onChangeText={setNotes} multiline maxLength={4000} />
      <Button title={busy ? C.saving : C.save} busy={busy} onPress={save} />
      {msg?.ok ? <Done tap={false}>{msg.text}</Done> : msg ? <Note kind="bad">{msg.text}</Note> : null}
      {status === 'completed' ? <AdminForm name="jobInvoice" label={C.createInvoice} kind="quiet" hidden={{ job_id: j.id }} onDone={reload} /> : null}
    </View>
  );
}

export function AdminJob({ params }: ScreenProps) {
  const r = useAdminRead<Data>('job', { id: params.id ?? '' }); const d = r.data; const C = d?.copy ?? ({} as Copy);
  const j = d?.job; const addr = j?.service_address;
  const ic = C.itemCols ?? {};
  return (
    <Page title={j ? `${C.title} ${jobRef(j)}` : 'Job'} {...r}>
      {d && j ? <>
        <Pill value={j.status} />
        <Section title={C.details} i={0}>
          <Facts rows={[[C.serviceType, words(j.service_type)], [C.customer, j.customer_email], [C.address, [addr?.line1, addr?.city].filter(Boolean).join(', ') || C.notSet],
            [C.scheduled, [longDay(s(j.scheduled_date)) || C.notSet, slot(s(j.scheduled_time_start), s(j.scheduled_time_end))].filter(Boolean).join(', ')], [C.quoted, j.quoted_amount_cad ? cad(Number(j.quoted_amount_cad)) : C.notSet],
            [C.final, j.final_amount_cad ? cad(Number(j.final_amount_cad)) : C.notSet], ...(j.notes ? [[C.customerNotes, s(j.notes)] as [string, string]] : [])]} />
        </Section>
        <Section title={C.controls} i={1}><Controls d={d} reload={r.reload} /></Section>
        {d.photos.length ? <Section title={C.photos} i={2}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {d.photos.map((p) => <View key={p.id} style={{ width: '31%', gap: space.xs }}><Photo uri={p.url} alt={p.photo_type} ratio={1} /><P quiet>{words(p.photo_type)}</P></View>)}
          </View>
        </Section> : null}
        {d.items.length ? <Section title={C.items} i={3}>
          {d.items.map((it) => <P key={it.id}>{`${it.description} · ${ic.qty} ${it.quantity} · ${ic.unit} ${cad(it.unit_price_cad)} · ${ic.total} ${cad(it.total_cad)}`}</P>)}
        </Section> : null}
        {d.timeEntries.length ? <Section title={C.time} i={4}>
          {d.timeEntries.map((t) => <P key={t.id}>{`${C.timeIn}: ${t.clock_in ? when(t.clock_in) : C.notSet} · ${C.timeOut}: ${t.clock_out ? when(t.clock_out) : C.notSet}${t.duration_mins ? ` · ${t.duration_mins} min` : ''}`}</P>)}
        </Section> : null}
        <Section title={C.messages} i={5}>
          {d.messages.length === 0 ? <Empty title={C.messagesEmpty} /> : d.messages.map((m) => (
            <View key={m.id} style={{ gap: 2 }}><P quiet>{`${words(m.sender_type)} · ${m.sender_email}`}</P><P>{m.message}</P></View>))}
          <AdminForm name="jobMessage" label={C.send} hidden={{ job_id: j.id }} fields={[{ k: 'message', label: C.messages, placeholder: C.messagePlaceholder, max: 2000, need: 'the message' }]} onDone={r.reload} />
        </Section>
      </> : null}
    </Page>
  );
}
