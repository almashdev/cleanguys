import { View } from 'react-native';
import { Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { words } from '../../api';
import { space } from '@almash/kit/native-app/theme';
import { Page, Pill, Section, when } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';

// The site's /admin/logs: emails, scheduled tasks, site checks, page errors and bug reports. Ids and counts, no addresses.
interface Logs {
  jobs: Array<{ name: string; at: string; ms: number; ok: boolean; error: string | null }>;
  emails: Array<{ id: string; template: string | null; category: string; status: string; provider: string | null; last_error: string | null; created_at: string; sent_at: string | null }>;
  errors: Array<{ path: string; message: string; seen: number; last_at: string }>;
  checks: Array<{ at: string; ok: boolean; detail: string | null }>;
  bugs: Array<{ id: string; path: string; body: string; status: string; at: string; by: string | null }>;
  copy: Copy;
}
const Line = ({ pill, text, more }: { pill?: string; text: string; more?: string | null }) => (
  <View style={{ gap: space.xs, paddingBottom: space.s }}>{pill ? <Pill value={pill} /> : null}<P>{text}</P>{more ? <Note kind="bad">{more}</Note> : null}</View>
);

export function AdminLogs() {
  const r = useAdminRead<Logs>('logs'); const l = r.data; const C = l?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Logs'} sub={C.sub} {...r}>
      {l ? <>
        <Section title={C.emails} i={0}>{l.emails.length ? l.emails.map((e) => <Line key={e.id} pill={e.status} text={`${e.template ? words(e.template) : C.custom} · ${e.category}${e.provider ? ` · ${e.provider}` : ''} · ${when(e.sent_at ?? e.created_at)}`} more={e.last_error} />) : <Empty title={C.emailsEmpty} />}</Section>
        <Section title={C.tasks} i={1}>{l.jobs.length ? l.jobs.map((j, i) => <Line key={i} pill={j.ok ? 'sent' : 'failed'} text={`${words(j.name)} · ${j.ms} ms · ${when(j.at)}${j.error ? ` · ${j.error}` : ''}`} />) : <Empty title={C.tasksEmpty} />}</Section>
        <Section title={C.checks} i={2}>{l.checks.length ? l.checks.map((c, i) => <Line key={i} pill={c.ok ? 'sent' : 'failed'} text={`${when(c.at)}${c.detail ? ` · ${c.detail}` : ''}`} />) : <Empty title={C.checksEmpty} />}</Section>
        <Section title={C.errors} i={3}>{l.errors.length ? l.errors.map((e, i) => <Line key={i} text={`${e.path} · ${e.message} · ${C.seen} ${e.seen} · ${when(e.last_at)}`} />) : <Empty title={C.errorsEmpty} />}</Section>
        <Section title={C.bugs} i={4}>{l.bugs.length ? l.bugs.map((b) => <Line key={b.id} pill={b.status} text={`${b.path} · ${b.by ?? C.staff} · ${when(b.at)}\n${b.body}`} />) : <Empty title={C.bugsEmpty} />}</Section>
      </> : null}
    </Page>
  );
}
