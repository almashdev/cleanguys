import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, Note, P, Photo, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { BUG_SEVERITY, BUG_STATUS, label, type BugRow, type Copy } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { takePhoto } from '../crew/files';
import { Choice, ListPage, Page, Pill, Section, useMe, when } from '../staff/parts';
import { ops, OpsForm } from './parts';
import { GuideTarget } from '../../guide-target';

// The site's /staff/bug-reports: an Admin sees every report and sets its status; staff see their own. The report form
// is the site's Report a bug, with up to three pictures from the phone's photos.
type List = { reports: BugRow[]; copy: Copy };

/** A picture of a report, read through the staff API (never a site link). */
function Shot({ id, n, alt }: { id: string; n: number; alt: string }) {
  const [uri, setUri] = useState<string | null>(null); const [bad, setBad] = useState<string | null>(null);
  useEffect(() => { ops.bugs<{ type: string; data: string }>({ op: 'shot', id, n }).then((r) => (r.ok ? setUri(`data:${r.data.type};base64,${r.data.data}`) : setBad(r.error))); }, [id, n]);
  return bad ? <P quiet>{bad}</P> : <Photo uri={uri} alt={alt} />;
}

function Report({ done }: { done: () => void }) {
  const [shots, setShots] = useState<string[]>([]); const [bad, setBad] = useState<string | null>(null);
  const [vals, setVals] = useState({ happened: '', expected: '', steps: '', severity: 'annoying' }); const [busy, setBusy] = useState(false); const [ok, setOk] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  async function add() { const p = await takePhoto('library'); if (!p) return; if ('error' in p) setBad(p.error); else { setBad(null); setShots((s) => [...s, p.data].slice(0, 3)); } }
  async function send() {
    setBusy(true); setOk(null); setBad(null);
    const r = await ops.bugs<{ message: string }>({ op: 'new', ...vals, photos: shots, page: '/staff/bug-reports' }); setBusy(false);
    if (!r.ok) { setBad(r.error); return; }
    setOk(r.data.message); setShots([]); setVals({ happened: '', expected: '', steps: '', severity: 'annoying' }); done();
  }
  if (!open) return <GuideTarget name="bug-report-open" page="/staff/bug-reports"><Button kind="quiet" title="Report a bug" onPress={() => setOpen(true)} /></GuideTarget>;
  return (
    <Card>
      <ReportFields vals={vals} set={setVals} />
      <Button kind="quiet" title={`Add a picture (${shots.length} of 3)`} onPress={add} disabled={shots.length >= 3} />
      <GuideTarget name="bug-report-send"><Button title="Send the report" busy={busy} onPress={send} /></GuideTarget>
      {bad ? <Note kind="bad">{bad}</Note> : null}{ok ? <GuideTarget name="bug-report-sent"><Note kind="ok">{ok}</Note></GuideTarget> : null}
    </Card>
  );
}
function ReportFields({ vals, set }: { vals: { happened: string; expected: string; steps: string; severity: string }; set: (v: { happened: string; expected: string; steps: string; severity: string }) => void }) {
  const on = (k: keyof typeof vals) => (t: string) => set({ ...vals, [k]: t });
  return (
    <View style={{ gap: space.m }}>
      <GuideTarget name="bug-report-happened" value={vals.happened}><Field label="What happened (at least 10 characters)" value={vals.happened} onChangeText={on('happened')} multiline maxLength={4000} /></GuideTarget>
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
      {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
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
