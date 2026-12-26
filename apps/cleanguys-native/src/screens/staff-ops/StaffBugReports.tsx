import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Done } from '@almash/kit/native-app/Done';
import { Button, Card, Field, Note, P, Photo, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { MAX_SHOTS, MIN_HAPPENED } from '@almash/kit/src/bug-report/logs.ts';
import { BUG_REPORT, BUG_SHOT, bugBody, bugGroup, bugSend } from '@almash/kit/src/bug-report/queue.ts';
import { BUG_SEVERITY, BUG_STATUS, label, type BugRow, type Copy } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { sendBug, uploads } from '../../uploads';
import { Choice, ListPage, Page, Pill, Section, useMe, when } from '../staff/parts';
import { ops } from './parts';
import { GuideTarget } from '../../guide-target';

// The site's /staff/bug-reports: an Admin sees every report and sets its status; staff see their own. The report form
// is the site's Report a bug, with up to six pictures from the phone's photos: each
// goes out as it is picked, and the report follows them by itself (kit bug-report/queue, REQ-112).
type List = { reports: BugRow[]; copy: Copy };

/** A picture of a report, read through the staff API (never a site link). */
function Shot({ id, n, alt }: { id: string; n: number; alt: string }) {
  const [uri, setUri] = useState<string | null>(null); const [bad, setBad] = useState<string | null>(null);
  useEffect(() => { ops.bugs<{ type: string; data: string }>({ op: 'shot', id, n }).then((r) => (r.ok ? setUri(`data:${r.data.type};base64,${r.data.data}`) : setBad(r.error))); }, [id, n]);
  return bad ? <P quiet>{bad}</P> : <Photo uri={uri} alt={alt} />;
}

const EMPTY = { happened: '', expected: '', steps: '', severity: 'annoying' };
function Report({ done }: { done: () => void }) {
  const [bad, setBad] = useState<string | null>(null);
  const [vals, setVals] = useState(EMPTY); const [busy, setBusy] = useState(false); const [ok, setOk] = useState<string | null>(null);
  const [open, setOpen] = useState(false); const [key, setKey] = useState(() => randomUUID()); const group = bugGroup(key);
  const sent = (words: string) => { setOk(words); setVals(EMPTY); setKey(randomUUID()); done(); };
  async function send() {
    setOk(null); setBad(null);
    if (vals.happened.trim().length < MIN_HAPPENED) { setBad(`Describe what happened in at least ${MIN_HAPPENED} characters.`); return; }
    const how = bugSend(uploads, group);
    if (how === 'stuck') { setBad('A picture was not sent. Retry it or remove it, then send the report.'); return; }
    // `role`: the picture and the report go with this sign-in, and are dropped when it ends (src/uploads.ts)
    const args = { ...vals, group: key, role: 'staff', portal: 'staff', page: '/staff/bug-reports', logs: [], context: { source: 'app' } };
    const later = (say: string) => { if (uploads.finishWhenSent({ group, kind: BUG_REPORT, args, label: 'Your bug report', href: '/staff/bug-reports' })) sent('Your report goes by itself when its pictures and a connection are there. You can carry on.'); else setBad(say); };
    if (how === 'later') { later(uploads.words.signIn); return; }
    setBusy(true);
    const r = await sendBug(bugBody(args, uploads.results(group))); setBusy(false);
    if (r.ok) { uploads.clear(group); sent('Thanks. The report is with the team.'); } else if (r.again) later(r.message); else setBad(r.message);
  }
  if (!open) return <GuideTarget name="bug-report-open" page="/staff/bug-reports"><Button kind="quiet" title="Report a bug" onPress={() => setOpen(true)} /></GuideTarget>;
  return (
    <Card>
      <ReportFields vals={vals} set={setVals} />
      <MultiPhoto box={uploads} group={group} sender={BUG_SHOT} args={{ role: 'staff', group: key, kind: 'upload' }} label={`Pictures (${MAX_SHOTS} at most)`} hint="Choose them all at once. They send while you write." max={MAX_SHOTS} maxMb={5} camera={false} chooseLabel="Add pictures" />
      <GuideTarget name="bug-report-send"><Button title="Send the report" busy={busy} onPress={send} /></GuideTarget>
      {bad ? <Note kind="bad">{bad}</Note> : null}{ok ? <GuideTarget name="bug-report-sent"><Note kind="ok">{ok}</Note></GuideTarget> : null}
    </Card>
  );
}
function ReportFields({ vals, set }: { vals: { happened: string; expected: string; steps: string; severity: string }; set: (v: { happened: string; expected: string; steps: string; severity: string }) => void }) {
  const on = (k: keyof typeof vals) => (t: string) => set({ ...vals, [k]: t });
  return (
    <View style={{ gap: space.m }}>
      <GuideTarget name="bug-report-happened" value={vals.happened}><Field label={`What happened (at least ${MIN_HAPPENED} characters)`} value={vals.happened} onChangeText={on('happened')} multiline maxLength={4000} /></GuideTarget>
      <Field label="What did you expect (optional)" value={vals.expected} onChangeText={on('expected')} multiline maxLength={2000} />
      <Field label="Steps to repeat it (optional)" value={vals.steps} onChangeText={on('steps')} multiline maxLength={4000} />
      <GuideTarget name="bug-report-severity" checked={!!vals.severity}><Choice f={{ k: 'severity', label: 'How bad is it', type: 'select', options: BUG_SEVERITY }} value={vals.severity} onChange={on('severity')} /></GuideTarget>
    </View>
  );
}

function One({ id }: { id: string }) {
  const me = useMe(); const [b, setB] = useState<BugRow | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => ops.bugs<BugRow>({ op: 'one', id }).then((r) => (r.ok ? (setB(r.data), setErr(null)) : setErr(r.error)));
  useEffect(() => { Promise.resolve().then(load); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!b) return <Page title="Bug report" loading={!err} error={err} reload={load} />;
  return (
    <Page title={`${b.number}: ${label(BUG_STATUS, b.status)}`} sub={`${label(BUG_SEVERITY, b.severity)}, from ${b.reporter?.name ?? 'staff'}, ${when(b.created_at)}, on ${b.page_path}`}>
      <Section title="What happened">
        <P>{b.happened}</P>
        {b.expected ? <P>{`Expected: ${b.expected}`}</P> : null}
        {b.steps ? <P quiet>{b.steps}</P> : null}
        {(b.screenshots ?? []).map((_, n) => <Shot key={n} id={b.id} n={n} alt={`Picture ${n + 1} of ${b.number}`} />)}
      </Section>
      <Section title="Last errors in the browser" i={1}>
        {b.client_logs?.length ? b.client_logs.map((l, i) => <Row key={i} title={`${l.kind}${l.status ? ` ${l.status}` : ''}`} detail={`${when(l.at)} · ${l.msg}`} />) : <Empty title="None were recorded." />}
      </Section>
      <Section title="Browser" i={2}><P quiet>{JSON.stringify(b.context ?? {}, null, 2)}</P></Section>
      {me?.role === 'admin' ? <Section title="Triage" i={3}>
        <Triage b={b} onDone={load} />
      </Section> : null}
    </Page>
  );
}
function Triage({ b, onDone }: { b: BugRow; onDone: () => void }) {
  const [status, setStatus] = useState(b.status); const [note, setNote] = useState(b.admin_notes ?? ''); const [fixed, setFixed] = useState(b.fixed_in ?? '');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setBusy(true); setMsg(null);
    const r = await ops.bugs<{ message: string }>({ op: 'update', id: b.id, status, note, fixed_in: fixed }); setBusy(false);
    if (!r.ok) setMsg({ ok: false, text: r.error }); else { setMsg({ ok: true, text: r.data.message }); onDone(); }
  }
  return (
    <View style={{ gap: space.m }}>
      <GuideTarget name="bug-report-status"><Choice f={{ k: 'status', label: 'Status', type: 'select', options: BUG_STATUS }} value={status} onChange={setStatus} /></GuideTarget>
      <Field label="Notes" value={note} onChangeText={setNote} multiline maxLength={8000} />
      <Field label="Fixed in" value={fixed} onChangeText={setFixed} maxLength={40} />
      <GuideTarget name="bug-report-save"><Button title="Save" busy={busy} onPress={save} /></GuideTarget>
      {msg?.ok ? <Done tap={false}>{msg.text}</Done> : msg ? <Note kind="bad">{msg.text}</Note> : null}
    </View>
  );
}

export function StaffBugReports({ params }: ScreenProps) {
  const go = useGo(); const me = useMe();
  const [d, setD] = useState<List | null>(null); const [err, setErr] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const load = async () => { const r = await ops.bugs<List>({ op: 'list' }); if (r.ok) { setD(r.data); setErr(null); } else setErr(r.error); setLoading(false); };
  useEffect(() => { if (!params.id) Promise.resolve().then(load); }, [params.id]);
  if (params.id) return <One id={params.id} />;
  const copy = d?.copy ?? {}; const rows = d?.reports ?? [];
  return (
    <ListPage<BugRow> bare title={copy.title ?? 'Bug reports'} sub={me?.role === 'admin' ? copy.subAdmin : copy.subStaff} read={{ error: err, loading, reload: load }} rows={rows} keyOf={(x) => x.id} empty={copy.empty ?? ''}
      top={<><P quiet>{`${rows.length} reports`}</P><Report done={load} /></>}
      render={(x) => (
        <GuideTarget name={x.id === rows[0]?.id ? 'bug-report-row' : `bug-report-row-${x.id}`} page="/staff/bug-reports"><Card onPress={() => go('StaffBugReports', { id: x.id })}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}><P>{x.number}</P><Pill value={x.status} /></View>
          <P quiet>{`${label(BUG_SEVERITY, x.severity)} · ${when(x.created_at)}`}</P>
          <P>{x.happened}</P>
        </Card></GuideTarget>
      )} />
  );
}
