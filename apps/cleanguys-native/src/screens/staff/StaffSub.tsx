import { Linking, View } from 'react-native';
import { actionWords, fillScript, progressWords, waitsOn, type Track } from '@almash/kit/steps';
import { Button, Card, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { SeeAccount } from '../admin/SeeAccount';
import { PhoneNumber } from './PhoneNumber';
import { space } from '@almash/kit/native-app/theme';
import { dollars, longDay } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { ActForm, type F, Facts, FilePhoto, Go, Page, Pill, Section, useMe, useRead, when } from './parts';
import { CallCard, type CallsOf } from './StaffCalls';
import { DataChecks, type Issue } from './DataCheckPopup';
import { FIRST_WORDS, FLAG_KINDS, SEVERITY, STATUS_WORDS, STEP_LABEL, docLabel } from './labels';
import { shortDay } from '../../ui/month';

// The site's /staff/subcontractors/[id]: one company. Answer the application, check its documents, its flags, jobs,
// ratings and payouts, pause, resume or suspend it.
interface Sub {
  meeting?: CallsOf;
  id: string; name: string; status: string; paused_reason: string | null; decline_reason: string | null; contact_name: string | null; legal_name: string | null; business_number: string | null; email: string; phone: string | null;
  address: string | null; city: string | null; postal: string | null; years: number | null; crew_size: number | null; about: string | null; services: string[]; areas: string[]; rating: number | null; review_count: number | null;
  applied_at: string; activated_at: string | null; agreement_signed_at: string | null; decided_by: string | null; steps: Record<string, boolean>; payouts_account: { payouts_enabled: boolean; currently_due: string[] } | null;
  documents: Array<{ id: string; kind: string; expires_on: string; status: string; note: string | null; key: string; created_at: string; reviewed_by: string | null }>;
  jobs: Array<{ id: string; job_number: string; status: string; date: string | null; service: string }>;
  ratings: Array<{ stars: number; by: string; note: string | null; job_number: string | null; created_at: string }>;
  flags: Array<{ id: string; kind: string; severity: string; note: string; status: string; answer: string | null; created_at: string; job_number: string | null; raised_by: string }>;
  payouts: Array<{ id: string; job_number: string; payout_cents: number; status: string; created_at: string }>;
  agreement_version?: number | null; agreement_current?: number | null; sign_again_by?: string | null;
  pay_terms?: { title: string; save: string; hint: string; before_title: string; lines: string[]; set_at: string | null; set_by: string | null; note: string | null; before: Array<{ words: string[]; at: string; by: string | null }>; fields: F[] | null } | null;
  data_checks: Issue[]; source: string | null; source_campaign: string | null; referred_by: string | null; first_choice?: boolean; track?: Track | null;
}

export function StaffSub({ params }: ScreenProps) {
  const go = useGo(); const me = useMe();
  const r = useRead<Sub | null>('sub', { id: params.id ?? '' }); const s = r.data;
  if (!s) return <Page title="Subcontractor" loading={r.loading} error={r.error ?? (r.loading ? null : 'That company was not found.')} reload={r.reload} />;
  const dispatch = me?.role === 'admin' || me?.role === 'dispatch';
  const done = () => r.reload(); const t = s.track, now = t?.stages.find((x) => x.state === 'current');
  return (
    <Page title={s.name} sub={`${STATUS_WORDS[s.status] ?? s.status}${s.first_choice && s.status === 'active' ? ', first choice for new jobs' : ''}${s.paused_reason ? `: ${s.paused_reason}` : ''} · applied ${when(s.applied_at)}${s.rating ? ` · ${Number(s.rating).toFixed(1)} of 5 from ${s.review_count}` : ''}`}>
      {s.source || s.referred_by ? <P quiet>{`Came from: ${s.source ?? 'not known'}${s.source_campaign ? ` (listing ${s.source_campaign})` : ''}${s.referred_by ? ` · referred by ${s.referred_by}` : ''}`}</P> : null}
      <DataChecks issues={s.data_checks ?? []} who={s.name}>
        {(s.data_checks ?? []).filter((i) => i.severity === 'warning').map((i) => (
          <View key={i.key} style={{ gap: space.s }}>
            <ActForm name="answerDataCheck" label={`Remind me later: ${i.label.toLowerCase()}`} kind="quiet" hidden={{ key: i.key, subject_id: s.id, answer: 'later' }} onDone={done} />
            <ActForm name="answerDataCheck" label="It is correct" kind="quiet" hidden={{ key: i.key, subject_id: s.id, answer: 'correct' }} onDone={done} fields={[{ k: 'reason', label: 'Why it is correct', max: 300 }]} />
          </View>))}
        {dispatch || me?.role === 'finance' ? <ActForm name="remindDataCheck" label="Email the company what to fix" hidden={{ subject_id: s.id }} onDone={done} /> : null}
      </DataChecks>
      {(s.status === 'applied' || s.status === 'pending') && dispatch ? (
        <Section title="Answer the application" i={0}>
          <P quiet>Approve and the company is emailed to sign in and finish onboarding. Decline and it is emailed your reason.</P>
          <ActForm name="decideSub" label="Approve to onboard" hidden={{ id: s.id, decision: 'approve' }} onDone={done} />
          <ActForm name="decideSub" label="Decline" kind="quiet" hidden={{ id: s.id, decision: 'decline' }} onDone={done} fields={[{ k: 'reason', label: 'Reason the applicant reads', max: 500 }]} />
        </Section>) : null}
      {t && now ? (
        <Section title="Joining" i={0}>
          <P>{`${waitsOn(t.actor, 'staff', 'CleanGuys').replace('the owner', 'the company')}. ${actionWords(now, 'staff')}`}</P>
          <P quiet>{`${progressWords(t)}. At this step: ${t.days_in_stage} day${t.days_in_stage === 1 ? '' : 's'}.`}</P>
          {now.blockers.length ? <P quiet>{`Still missing: ${now.blockers.join(', ')}`}</P> : null}
          {t.actor === 'owner' ? <P quiet>{`When you call: ${fillScript(now.call_script, { first_name: (s.contact_name ?? '').split(' ')[0] || 'there' })}`}</P> : null}
          {t.actor === 'owner' && dispatch ? <ActForm name="nudgeCrew" label="Email a reminder" kind="quiet" hidden={{ id: s.id }} onDone={done} /> : null}
        </Section>) : null}
      {dispatch ? <CallCard m={s.meeting} hidden={{ fleet_id: s.id }} first={(s.contact_name ?? '').split(' ')[0] ?? ''} done={done} i={1} /> : null}
      <Section title="Onboarding" right={<Pill value={s.status === 'pending' ? 'applied' : s.status} />} i={1}>
        {Object.entries(s.steps).map(([k, ok]) => <P key={k}>{`${ok ? '✓' : '○'} ${STEP_LABEL[k] ?? k}: ${ok ? 'done' : 'not yet'}`}</P>)}
        {s.payouts_account && !s.payouts_account.payouts_enabled ? <P quiet>The payout provider still needs: {s.payouts_account.currently_due.join(', ') || 'the company to finish its set-up'}.</P> : null}
      </Section>
      <Section title="Documents" i={2}>
        {s.documents.length === 0 ? <Empty title="No document uploaded yet." /> : s.documents.map((d) => (
          <Card key={d.id}>
            <P>{`${docLabel(d.kind)} · expires ${longDay(d.expires_on)}`}</P><Pill value={d.status} />
            <FilePhoto fileKey={d.key} alt={docLabel(d.kind)} />
            {d.note ? <P quiet>Note: {d.note}</P> : null}{d.reviewed_by ? <P quiet>Checked by {d.reviewed_by}</P> : null}
            {d.status === 'waiting' && dispatch ? <>
              <ActForm name="reviewDocument" label="Approve" hidden={{ id: d.id, fleet_id: s.id, decision: 'approve' }} onDone={done} />
              <ActForm name="reviewDocument" label="Send back" kind="quiet" hidden={{ id: d.id, fleet_id: s.id, decision: 'reject' }} onDone={done} fields={[{ k: 'note', label: 'What to fix', max: 500 }]} />
            </> : null}
          </Card>))}
      </Section>
      <Section title="Quality flags" i={3}>
        {s.flags.length === 0 ? <Empty title="No flag." /> : s.flags.map((x) => (
          <View key={x.id} style={{ gap: space.s }}>
            <P>{`${x.kind.replace(/_/g, ' ')} (${x.severity}) · ${when(x.created_at)}${x.job_number ? ` · job ${x.job_number}` : ''} · ${x.raised_by}`}</P><Pill value={x.status} />
            <P quiet>{x.note}</P>{x.answer ? <P quiet>Closed: {x.answer}</P> : null}
            {x.status === 'open' && dispatch ? <ActForm name="closeFlag" label="Close the flag" kind="quiet" hidden={{ id: x.id, fleet_id: s.id }} onDone={done} fields={[{ k: 'answer', label: 'How it was settled', max: 500 }]} /> : null}
          </View>))}
        {dispatch ? <ActForm name="flagSub" label="Record a flag" kind="quiet" hidden={{ fleet_id: s.id }} onDone={done} fields={[
          { k: 'kind', label: 'About', type: 'select', options: FLAG_KINDS }, { k: 'severity', label: 'How serious', type: 'select', options: SEVERITY }, { k: 'note', label: 'What happened', max: 1000 }]} /> : null}
      </Section>
      <Section title="Jobs" i={4}>{s.jobs.length === 0 ? <Empty title="No job yet." /> : s.jobs.map((j) => <Go key={j.id} title={j.job_number} detail={`${j.service} · ${j.date ? shortDay(j.date) : 'no date'} · ${j.status.replace(/_/g, ' ')}`} onPress={() => go('StaffJob', { id: j.id })} />)}</Section>
      <Section title="Ratings" i={5}>{s.ratings.length === 0 ? <Empty title="No rating yet." /> : s.ratings.map((x, i) => <P key={i}>{`${x.stars} of 5 by ${x.by === 'staff' ? 'Dispatch' : 'the client'}${x.job_number ? ` on ${x.job_number}` : ''}${x.note ? `: ${x.note}` : ''}`}</P>)}</Section>
      <Section title="Company" i={6}>
        <Facts rows={[
          ['Legal name', s.legal_name ?? 'not given'], ['Business number', s.business_number ?? 'not given'], ['Contact', `${s.contact_name ?? ''} · ${s.email}`],
          ['Address', [s.address, s.city, s.postal].filter(Boolean).join(', ') || 'not given'], ['Services', s.services.join(', ')], ['Areas', s.areas.join(', ')],
          ...(s.years != null ? [['Years in business', String(s.years)] as [string, string]] : []), ...(s.crew_size ? [['Crew size', String(s.crew_size)] as [string, string]] : []),
          ...(s.about ? [['About', s.about] as [string, string]] : []), ['Agreement', s.agreement_signed_at ? `signed ${when(s.agreement_signed_at)}${s.agreement_version ? `, version ${s.agreement_version}` : ''}${s.sign_again_by ? `. Asked to sign version ${s.agreement_current} by ${longDay(s.sign_again_by)}` : ''}` : 'not signed']]} />
        <Button kind="quiet" title={`Email ${s.email}`} onPress={() => Linking.openURL(`mailto:${s.email}`)} />
        {s.phone ? <PhoneNumber value={s.phone} kind="crew" id={s.id} /> : null}
        {me?.role === 'admin' && !['declined', 'suspended'].includes(s.status) ? <SeeAccount kind="crew" id={s.id} name={s.name} /> : null}
      </Section>
      {s.pay_terms && !['declined', 'suspended'].includes(s.status) ? (
        <Section title={s.pay_terms.title} i={7}>
          {s.pay_terms.lines.map((w) => <P key={w}>{w}</P>)}
          {s.pay_terms.set_at ? <P quiet>{`Set ${when(s.pay_terms.set_at)}${s.pay_terms.set_by ? ` by ${s.pay_terms.set_by}` : ''}.${s.pay_terms.note ? ` ${s.pay_terms.note}` : ''}`}</P> : null}
          {s.pay_terms.fields ? <><P quiet>{s.pay_terms.hint}</P><ActForm name="savePayTerms" label={s.pay_terms.save} kind="quiet" hidden={{ id: s.id }} onDone={done} fields={s.pay_terms.fields} /></> : null}
          {s.pay_terms.before.length ? <><P>{s.pay_terms.before_title}</P>{s.pay_terms.before.map((b) => <P key={b.at} quiet>{`${when(b.at)}${b.by ? `, ${b.by}` : ''}: ${b.words.join(' ')}`}</P>)}</> : null}
        </Section>) : null}
      <Section title="Payouts" i={7}>{s.payouts.length === 0 ? <Empty title="No payout yet." /> : s.payouts.map((p) => <P key={p.id}>{`${p.job_number} · ${dollars(p.payout_cents)} · ${p.status.replace(/_/g, ' ')}`}</P>)}</Section>
      {dispatch && ['active', 'paused', 'onboarding', 'suspended'].includes(s.status) ? (
        <Section title="Pause or resume" i={8}>
          {s.status === 'paused' || s.status === 'suspended' ? <ActForm name="setSubStatus" label="Resume offers" hidden={{ id: s.id, status: 'active' }} onDone={done} />
            : <ActForm name="setSubStatus" label="Pause offers" kind="quiet" hidden={{ id: s.id, status: 'paused' }} onDone={done} fields={[{ k: 'reason', label: 'Reason the company reads', max: 300 }]} />}
          {me?.role === 'admin' && s.status !== 'suspended' ? <ActForm name="setSubStatus" label="Suspend (ends its sign-in)" kind="quiet" hidden={{ id: s.id, status: 'suspended' }} onDone={done} fields={[{ k: 'reason', label: 'Reason', max: 300 }]} /> : null}
        </Section>) : null}
      {me?.role === 'admin' && (s.status === 'active' || s.first_choice) ? (
        <Section title="First choice" i={9}>
          <P quiet>{FIRST_WORDS(!!s.first_choice, s.status === 'active')}</P>
          <ActForm name="firstCrew" label={s.first_choice ? 'No first choice' : 'Make it the first choice'} kind="quiet" hidden={{ id: s.id, on: String(!s.first_choice) }} onDone={done} />
        </Section>) : null}
      {s.decline_reason ? <Section title="Declined" i={10}><P>{`${s.decline_reason}${s.decided_by ? ` (${s.decided_by})` : ''}`}</P></Section> : null}
    </Page>
  );
}
