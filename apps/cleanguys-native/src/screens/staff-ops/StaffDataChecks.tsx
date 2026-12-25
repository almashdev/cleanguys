import { View } from 'react-native';
import { Card, Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import type { DataIssues, Issue } from '../../api/staff-ops';
import { Go, Page, Section, useMe, useOpen } from '../staff/parts';
import { OpsForm, useOps } from './parts';

// The site's /staff/data-checks: companies and clients with a job coming whose record has something wrong. A blocking
// issue cannot be put off; the others can be put off or marked correct with a reason.
function Answer({ issue, subject, done }: { issue: Issue; subject: string; done: () => void }) {
  if (issue.severity === 'blocking') return <Note kind="bad">Must be fixed: it cannot be put off.</Note>;
  return (
    <View style={{ gap: space.s }}>
      <OpsForm name="answerDataCheck" label="Remind me later" kind="quiet" hidden={{ key: issue.key, subject_id: subject, answer: 'later' }} onDone={done} />
      <OpsForm name="answerDataCheck" label="It is correct" kind="quiet" hidden={{ key: issue.key, subject_id: subject, answer: 'correct' }} fields={[{ k: 'reason', label: 'Why it is correct', max: 300 }]} onDone={done} />
    </View>
  );
}
const Issues = ({ issues, subject, done }: { issues: Issue[]; subject: string; done: () => void }) => (
  <>{issues.map((i) => <View key={i.key} style={{ gap: space.s }}><P>{`${i.label}. ${i.message}`}</P><P quiet>{i.fix}</P><Answer issue={i} subject={subject} done={done} /></View>)}</>
);
export function StaffDataChecks() {
  const r = useOps<DataIssues>('data_issues', {}, 30); const me = useMe(); const open = useOpen(); const d = r.data;
  const can = me?.role === 'admin' || me?.role === 'dispatch' || me?.role === 'finance';
  return (
    <Page title={r.copy.title ?? 'Data checks'} sub={r.copy.sub} loading={r.loading} error={r.error} reload={r.reload}>
      {d ? <>
        <Section title={`Subcontractor companies (${d.subs.length})`}>
          {d.subs.length === 0 ? <Empty title={r.copy.subsEmpty ?? ''} /> : d.subs.map((s) => (
            <Card key={s.id}>
              {open(`/staff/subcontractors/${s.id}`) ? <Go title={s.name} status={s.status} onPress={open(`/staff/subcontractors/${s.id}`)!} /> : <P>{`${s.name} · ${s.status}`}</P>}
              <Issues issues={s.issues} subject={s.id} done={r.reload} />
              {can ? <OpsForm name="remindDataCheck" label="Email the company what to fix" hidden={{ subject_id: s.id }} /> : null}
            </Card>))}
        </Section>
        <Section title={`Clients with a job coming (${d.clients.length})`} i={1}>
          {d.clients.length === 0 ? <Empty title={r.copy.clientsEmpty ?? ''} /> : d.clients.map((c) => (
            <Card key={c.id}>
              {c.job_id && open(`/staff/jobs/${c.job_id}`) ? <Go title={c.name} onPress={open(`/staff/jobs/${c.job_id}`)!} /> : <P>{c.name}</P>}
              <Issues issues={c.issues} subject={c.id} done={r.reload} />
            </Card>))}
        </Section>
      </> : null}
    </Page>
  );
}
