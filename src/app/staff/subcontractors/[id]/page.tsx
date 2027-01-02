import Link from 'next/link';
import '@almash/kit/steps/steps.css';
import type { Track } from '@almash/kit/steps';
import { StepsCard } from '@almash/kit/steps/StepsCard';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { docLabel, FIRST_WORDS, FLAG_KINDS, staffFile, STATUS_WORDS, STEP_LABEL } from '@/features/subs/labels';
import { PayTermsCard } from '@/features/subs/PayTermsCard';
import type { PayTerms } from '@/features/subs/program';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { closeFlag, decideSub, firstCrew, flagSub, nudgeCrew, reviewDocument, setSubStatus } from '@/server/actions/subs-staff';
import { requireStaff } from '@/server/session';
import { DataCheckPopup, type Issue } from '@/features/checks/DataCheckPopup';
import { answerDataCheck, remindDataCheck } from '@/server/actions/staff';
import { ADMIN_COPY } from '@/features/admin/copy';
import { seeAccount } from '@/server/actions/view-as';
import { Phone } from '@/features/staff/Phone';
import { CallCard } from '@/features/meetings/StaffCalls';
import type { CallsOf } from '@/features/meetings/model';

interface Sub {
  meeting: CallsOf;
  id: string; name: string; status: string; paused_reason: string | null; decline_reason: string | null; contact_name: string | null; legal_name: string | null; business_number: string | null; email: string; phone: string | null;
  address: string | null; city: string | null; postal: string | null; years: number | null; crew_size: number | null; about: string | null; services: string[]; areas: string[]; rating: number | null; review_count: number | null;
  applied_at: string; activated_at: string | null; agreement_signed_at: string | null; decided_by: string | null; steps: Record<string, boolean>; payouts_account: { payouts_enabled: boolean; currently_due: string[] } | null;
  documents: Array<{ id: string; kind: string; expires_on: string; status: string; note: string | null; key: string; created_at: string; reviewed_by: string | null }>;
  jobs: Array<{ id: string; job_number: string; status: string; date: string | null; service: string }>;
  ratings: Array<{ stars: number; by: string; note: string | null; job_number: string | null; created_at: string }>;
  flags: Array<{ id: string; kind: string; severity: string; note: string; status: string; answer: string | null; created_at: string; job_number: string | null; raised_by: string }>;
  payouts: Array<{ id: string; job_number: string; payout_cents: number; status: string; created_at: string }>;
  data_checks: Issue[]; source: string | null; source_campaign: string | null; referred_by: string | null; first_choice: boolean; track: Track | null;
  pay_terms: PayTerms | null; agreement_version: number | null; agreement_current: number | null; sign_again_by: string | null;
}
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

export default async function SubPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/subcontractors');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let s: Sub | null;
  try { s = await door<Sub | null>(me, 'staff_read', 'sub', { id }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  if (!s) notFound();
  const dispatch = me.role === 'admin' || me.role === 'dispatch';
  return (
    <>
      <p className="crumbs mb-2 text-sm"><Link href="/staff/subcontractors" className="text-teal-800 underline">Subcontractors</Link> / {s.name}</p>
      <PageTitle title={s.name} sub={`${STATUS_WORDS[s.status] ?? s.status}${s.first_choice && s.status === 'active' ? ', first choice for new jobs' : ''}${s.paused_reason ? `: ${s.paused_reason}` : ''} · applied ${when(s.applied_at)}${s.rating ? ` · ${Number(s.rating).toFixed(1)} of 5 from ${s.review_count}` : ''}`} />
      {s.source || s.referred_by ? <p className="mb-4 text-sm text-slate-700" data-testid="sub-source">Came from: {s.source ?? 'not known'}{s.source_campaign ? ` (listing ${s.source_campaign})` : ''}{s.referred_by ? ` · referred by ${s.referred_by}` : ''}</p> : null}
      <DataCheckPopup issues={s.data_checks ?? []} who={s.name}>
        {(s.data_checks ?? []).filter((i) => i.severity === 'warning').map((i) => (
          <div key={i.key} className="flex flex-wrap items-end gap-3">
            <ActionForm action={answerDataCheck} label="It is correct" tone="quiet" hidden={{ key: i.key, subject_id: s.id, answer: 'correct' }}><label className="text-sm font-semibold">Why it is correct<input name="reason" maxLength={300} className={`${input} w-56 max-w-full`} /></label></ActionForm>
            <ActionForm action={answerDataCheck} label={`Remind me later: ${i.label.toLowerCase()}`} tone="quiet" hidden={{ key: i.key, subject_id: s.id, answer: 'later' }} />
          </div>))}
        {dispatch || me.role === 'finance' ? <ActionForm action={remindDataCheck} label="Email the company what to fix" hidden={{ subject_id: s.id }} /> : null}
      </DataCheckPopup>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {(s.status === 'applied' || s.status === 'pending') && dispatch ? (
            // density-allow: most cards show only at their own step of the company
            <Card title="Answer the application">
              <p className="mb-3 text-sm text-slate-700">Approve and the company is emailed to sign in and finish onboarding. Decline and it is emailed your reason.</p>
              <div className="space-y-4">
                <ActionForm action={decideSub} label="Approve to onboard" hidden={{ id: s.id, decision: 'approve' }} />
                <ActionForm action={decideSub} label="Decline" tone="quiet" hidden={{ id: s.id, decision: 'decline' }}>
                  <label className="text-sm font-semibold">Reason the applicant reads<input name="reason" maxLength={500} className={`${input} w-80 max-w-full`} /></label>
                </ActionForm>
              </div>
            </Card>) : null}
          {dispatch ? <CallCard m={s.meeting} hidden={{ fleet_id: s.id }} back={`/staff/subcontractors/${s.id}`} first={(s.contact_name ?? '').split(' ')[0] ?? ''} /> : null}
          {s.track?.stage ? (
            <Card title="Joining"><StepsCard t={s.track} viewer="staff" brand="CleanGuys" supplier="the company" script={{ first_name: (s.contact_name ?? '').split(' ')[0] || 'there' }}
              actions={s.track.actor === 'owner' && dispatch ? <ActionForm action={nudgeCrew} label="Email a reminder" tone="quiet" hidden={{ id: s.id }} /> : null} /></Card>) : null}
          {s.track?.stage && (!s.payouts_account || s.payouts_account.payouts_enabled) ? null : <Card title="Onboarding" action={<Pill value={s.status === 'pending' ? 'applied' : s.status} />}>
            {s.track?.stage ? <p className="text-sm">What is still missing is in the Joining card.</p> : <ul className="grid gap-2 text-sm sm:grid-cols-2">{Object.entries(s.steps).map(([k, ok]) => <li key={k}><span aria-hidden="true">{ok ? '✓' : '○'}</span> {STEP_LABEL[k] ?? k}: <span className="font-semibold">{ok ? 'done' : 'not yet'}</span></li>)}</ul>}
            {s.payouts_account && !s.payouts_account.payouts_enabled ? <p className="mt-2 text-sm text-slate-700">The payout provider still needs: {s.payouts_account.currently_due.join(', ') || 'the company to finish its set-up'}.</p> : null}
          </Card>}
          <Card title="Documents">
            {s.documents.length === 0 ? <Empty>No document uploaded yet.</Empty> : (
              <ul className="space-y-4">{s.documents.map((d) => (
                <li key={d.id} className="text-sm">
                  <p><span className="font-semibold">{docLabel(d.kind)}</span> · expires {longDay(d.expires_on)} · <Pill value={d.status} /> · <a className="underline" href={staffFile(d.key)} target="_blank" rel="noopener">Open the file</a></p>
                  {d.note ? <p className="text-slate-700">Note: {d.note}</p> : null}{d.reviewed_by ? <p className="text-slate-700">Checked by {d.reviewed_by}</p> : null}
                  {d.status === 'waiting' && dispatch ? (
                    <div className="mt-2 space-y-2">
                      <ActionForm action={reviewDocument} label="Approve" hidden={{ id: d.id, fleet_id: s!.id, decision: 'approve' }} />
                      <ActionForm action={reviewDocument} label="Send back" tone="quiet" hidden={{ id: d.id, fleet_id: s!.id, decision: 'reject' }}>
                        <label className="text-sm font-semibold">What to fix<input name="note" maxLength={500} className={`${input} w-72 max-w-full`} /></label>
                      </ActionForm>
                    </div>) : null}
                </li>))}</ul>)}
          </Card>
          <Card title="Quality flags">
            {s.flags.length === 0 ? <Empty>No flag.</Empty> : (
              <Listed id="company-flags" filters={['Status']} by={s.flags.map((x) => ({ About: x.kind, Added: when(x.created_at), Status: x.status }))}><ul className="space-y-3">{s.flags.map((x) => (
                <li key={x.id} className="text-sm"><p><span className="font-semibold">{x.kind.replace(/_/g, ' ')}</span> ({x.severity}) · {when(x.created_at)}{x.job_number ? ` · job ${x.job_number}` : ''} · {x.raised_by} · <Pill value={x.status} /></p>
                  <p className="text-slate-700">{x.note}</p>{x.answer ? <p className="text-slate-700">Closed: {x.answer}</p> : null}
                  {x.status === 'open' && dispatch ? <div className="mt-2"><ActionForm action={closeFlag} label="Close the flag" tone="quiet" hidden={{ id: x.id, fleet_id: s!.id }}><label className="text-sm font-semibold">How it was settled<input name="answer" maxLength={500} className={`${input} w-72 max-w-full`} /></label></ActionForm></div> : null}
                </li>))}</ul></Listed>)}
            {dispatch ? (
              <div className="mt-4"><ActionForm action={flagSub} label="Record a flag" tone="quiet" hidden={{ fleet_id: s.id }}>
                <label className="text-sm font-semibold">About<select name="kind" className={input}>{FLAG_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className="text-sm font-semibold">How serious<select name="severity" className={input}><option value="minor">Minor</option><option value="major">Major</option></select></label>
                <label className="text-sm font-semibold">What happened<input name="note" maxLength={1000} className={`${input} w-72 max-w-full`} /></label>
              </ActionForm></div>) : null}
          </Card>
          <Card title="Jobs">
            {s.jobs.length === 0 ? <Empty>No job yet.</Empty> : <Listed id="company-jobs" filters={['Status', 'Service']} by={s.jobs.map((j) => ({ Job: j.job_number, Date: j.date, Status: j.status, Service: j.service }))}><ul className="space-y-1 text-sm">{s.jobs.map((j) => <li key={j.id}><Link className="underline" href={`/staff/jobs/${j.id}`}>{j.job_number}</Link> · {j.service} · {j.date ? longDay(j.date) : 'no date'} · <Pill value={j.status} /></li>)}</ul></Listed>}
          </Card>
          <Card title="Ratings">
            {s.ratings.length === 0 ? <Empty>No rating yet.</Empty> : <Listed id="company-ratings" filters={['Stars', 'By']} by={s.ratings.map((r) => ({ Job: r.job_number, Stars: `${r.stars} of 5`, By: r.by === 'staff' ? 'Dispatch' : 'The client' }))}><ul className="space-y-1 text-sm">{s.ratings.map((r, i) => <li key={i}>{r.stars} of 5 by {r.by === 'staff' ? 'Dispatch' : 'the client'}{r.job_number ? ` on ${r.job_number}` : ''}{r.note ? `: ${r.note}` : ''}</li>)}</ul></Listed>}
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card title="Company">
            <dl className="space-y-1 text-sm">
              <div><dt className="inline text-slate-700">Legal name: </dt><dd className="inline">{s.legal_name ?? 'not given'}</dd></div>
              <div><dt className="inline text-slate-700">Business number: </dt><dd className="inline">{s.business_number ?? 'not given'}</dd></div>
              <div><dt className="inline text-slate-700">Contact: </dt><dd className="inline">{s.contact_name ?? ''} · {s.email} · <Phone value={s.phone} kind="crew" id={s.id} none="no phone" /></dd></div>
              <div><dt className="inline text-slate-700">Address: </dt><dd className="inline">{[s.address, s.city, s.postal].filter(Boolean).join(', ') || 'not given'}</dd></div>
              <div><dt className="inline text-slate-700">Services: </dt><dd className="inline">{s.services.join(', ')}</dd></div>
              <div><dt className="inline text-slate-700">Areas: </dt><dd className="inline">{s.areas.join(', ')}</dd></div>
              {s.years != null ? <div><dt className="inline text-slate-700">Years in business: </dt><dd className="inline">{s.years}</dd></div> : null}
              {s.crew_size ? <div><dt className="inline text-slate-700">Crew size: </dt><dd className="inline">{s.crew_size}</dd></div> : null}
              {s.about ? <div><dt className="text-slate-700">About</dt><dd>{s.about}</dd></div> : null}
              <div><dt className="inline text-slate-700">Agreement: </dt><dd className="inline">{s.agreement_signed_at ? `signed ${when(s.agreement_signed_at)}${s.agreement_version ? `, version ${s.agreement_version}` : ''}${s.sign_again_by ? `. Asked to sign version ${s.agreement_current} by ${longDay(s.sign_again_by)}` : ''}` : 'not signed'}</dd></div>
            </dl>
            {me.role === 'admin' && !['declined', 'suspended'].includes(s.status) ? <div className="mt-4"><ActionForm action={seeAccount} label={ADMIN_COPY.look.see} tone="quiet" hidden={{ kind: 'crew', id: s.id }} /></div> : null}
          </Card>
          {s.pay_terms && !['declined', 'suspended'].includes(s.status) ? <PayTermsCard id={s.id} t={s.pay_terms} admin={me.role === 'admin'} /> : null}
          <Card title="Payouts">{s.payouts.length === 0 ? <Empty>No payout yet.</Empty> : <Listed id="company-payouts" filters={['Status']} by={s.payouts.map((p) => ({ Job: p.job_number, Status: p.status }))}><ul className="space-y-1 text-sm">{s.payouts.map((p) => <li key={p.id}>{p.job_number} · {dollars(p.payout_cents)} · <Pill value={p.status} /></li>)}</ul></Listed>}</Card>
          {dispatch && ['active', 'paused', 'onboarding', 'suspended'].includes(s.status) ? (
            <Card title="Pause or resume">
              <div className="space-y-4">
                {s.status === 'paused' || s.status === 'suspended' ? <ActionForm action={setSubStatus} label="Resume offers" hidden={{ id: s.id, status: 'active' }} /> : (
                  <ActionForm action={setSubStatus} label="Pause offers" tone="quiet" hidden={{ id: s.id, status: 'paused' }}><label className="w-full text-sm font-semibold">Reason the company reads<input name="reason" maxLength={300} className={`${input} w-full`} /></label></ActionForm>)}
                {me.role === 'admin' && s.status !== 'suspended' ? <ActionForm action={setSubStatus} label="Suspend (ends its sign-in)" tone="quiet" hidden={{ id: s.id, status: 'suspended' }}><label className="w-full text-sm font-semibold">Reason<input name="reason" maxLength={300} className={`${input} w-full`} /></label></ActionForm> : null}
              </div>
            </Card>) : null}
          {me.role === 'admin' && (s.status === 'active' || s.first_choice) ? (
            <Card title="First choice">
              <p className="mb-3 text-sm text-slate-700">{FIRST_WORDS(s.first_choice, s.status === 'active')}</p>
              <ActionForm action={firstCrew} label={s.first_choice ? 'No first choice' : 'Make it the first choice'} tone="quiet" hidden={{ id: s.id, on: String(!s.first_choice) }} />
            </Card>) : null}
          {s.decline_reason ? <Card title="Declined"><p className="text-sm">{s.decline_reason}{s.decided_by ? ` (${s.decided_by})` : ''}</p></Card> : null}
        </div>
      </div>
    </>
  );
}
