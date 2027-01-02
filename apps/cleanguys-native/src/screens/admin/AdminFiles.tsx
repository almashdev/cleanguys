import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { longDay } from '../../api/staff';
import { Page, Section, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/files (0273): keep times per kind, what would be deleted, what stays and why, the switch and the legal holds.
interface Data {
  on: boolean; due: number; kept: number; line: string; copy: Copy;
  kinds: Array<{ key: string; label: string; hint: string; months: number; files: number; due: number; held: number }>;
  would_go: Array<{ key: string; label: string; due_on: string }>; stays: Array<{ key: string; label: string; why: string }>;
  holds: Array<{ id: string; job_number: string; reason: string; by: string | null; at: string }>;
}
export function AdminFiles() {
  const r = useAdminRead<Data>('files'); const d = r.data; const c = d?.copy;
  return (
    <Page title={c?.title ?? 'Files kept'} sub={c?.sub} {...r}>
      {d && c ? <>
        <Section title={d.on ? c.on! : c.off!} i={0}>
          <P>{d.line}</P>
          <AdminForm key={String(d.on)} name="switchFiles" label={d.on ? c.turnOff! : c.turnOn!} kind="quiet" hidden={{ on: d.on ? 'false' : 'true', seen: String(d.due) }} onDone={r.reload} />
          <P quiet>{c.switchNote}</P>
        </Section>
        <Section title={c.kinds!} i={1}>
          {d.kinds.map((k) => (
            <View key={k.key} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{k.label}</P><P quiet>{`${k.hint} ${k.files} on file, ${k.due} past their time, ${k.held} of those kept.`}</P>
              <AdminForm name="saveSetting" label={c.save!} keep hidden={{ key: k.key }} onDone={r.reload} fields={[{ k: 'value', label: 'Months', type: 'int', init: String(k.months), max: 3, need: 'the months' }]} />
            </View>))}
          <P quiet>{c.never}</P>
        </Section>
        <Section title={`${c.would} (${d.due})`} i={2}>{d.would_go.length ? d.would_go.map((x) => <P key={x.key}>{`${x.label} · ${c.since} ${longDay(x.due_on)}`}</P>) : <P quiet>{c.wouldEmpty}</P>}{d.due > d.would_go.length ? <P quiet>{c.first}</P> : null}</Section>
        <Section title={`${c.stays} (${d.kept})`} i={3}>{d.stays.length ? d.stays.map((x) => <P key={x.key}>{`${x.label} · ${x.why}`}</P>) : <P quiet>{c.staysEmpty}</P>}</Section>
        <Section title={c.holds!} i={4}>
          {d.holds.length ? d.holds.map((h) => (
            <View key={h.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{`${h.job_number} · ${h.reason} · ${h.by ?? 'Staff'} · ${when(h.at)}`}</P>
              <AdminForm name="endFileHold" label={c.end!} kind="quiet" hidden={{ id: h.id }} onDone={r.reload} fields={[{ k: 'reason', label: c.endWhy!, max: 300, need: 'why it ends' }]} />
            </View>)) : <P quiet>{c.holdsEmpty}</P>}
        </Section>
      </> : null}
    </Page>
  );
}
