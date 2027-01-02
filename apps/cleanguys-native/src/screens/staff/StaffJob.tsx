import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Card, Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { PhoneNumber } from './PhoneNumber';
import { space } from '@almash/kit/native-app/theme';
import { can, dollars, longDay } from '../../api/staff';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { LATER, uploads, useArrived } from '../../uploads';
import { saveOnItsWay } from '../../save-gate';
import { staffTierLine, type RewardStatus } from '../../api/rewards';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { Flag, upper, WeatherSource } from '../../ui/flag';
import { ActForm, Facts, FilePhoto, Go, Page, Pill, Section, staff, useMe, useOpen, useRead, when, type F } from './parts';
import { FLAG_KINDS, SEVERITY } from './labels';
import { ANYWAY, FixPayment, METHODS, NoTransfer, whichInvoice, type FixPay } from './PayFix';
import { DataChecks, type Issue } from './DataCheckPopup';
import { shortDay, slot } from '../../ui/month';
import { Ready } from '../../ui/ready';
import { BOOK_ANYWAY, STEP_WORDS, stepChoices, type Step } from '../../api/steps';
import type { ReadyLine } from '@almash/kit/ready/model';

// The site's /staff/jobs/[id]: one job for Dispatch, Finance and Sales. Booking and schedule, the subcontractor side,
// change requests, money (invoice, charges, payments by hand, refunds), repeat visits, tips, crew notes and hours,
// fees with their evidence, damage claims, disputes and cancelling. Each form is the site's action of the same name.
interface Pay extends FixPay { id: string; reference: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; error: string | null; note: string | null }
interface Ev { id: string; kind: string; key: string | null; note: string | null }
interface Job {
  rewards: RewardStatus | null;
  id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; preferred_date: string | null; notes: string | null;
  cancelled_by: string | null; cancel_reason: string | null; alt_contact: { name: string; phone: string | null } | null; start: string | null; end: string | null; fleet_id: string | null; site: boolean; crews: Array<{ id: string; name: string }>; client: { person: string | null; name: string | null; email: string; phone: string | null } | null; crew: string | null;
  quote: { id: string; number: string; signed_at: string | null; deposit_cents: number; deposit_paid_at: string | null; booked_by: string | null; book_reason: string | null } | null;
  lines: Array<{ label: string; quantity: number; total_cents: number }>;
  changes: Array<{ id: string; kind: string; new_date: string | null; hours: number | null; note: string | null; status: string; answer: string | null; created_at: string }>;
  proposals?: Array<{ id: string; new_date: string; note: string | null; status: string; answer: string | null; ends_at: string; created_at: string }>;
  todos: Array<{ id: string; title: string; done_at: string | null }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; on_invoice?: { id: string; number: string; status: string } | null; payments: Pay[]; charges: Array<{ id: string; kind: string; label: string; amount_cents: number; tax_cents: number; invoiced: boolean; emailed: boolean; evidence_status: string; override_reason: string | null;
      evidence: { photos: number; photos_needed: number; how: string; missing: string[]; items: Ev[] } | null }>;
    invoices: Array<{ id: string; number: string; amount_cents: number; status: string; due_date: string | null; token: string }>; refunds: Array<{ id: string; amount_cents: number; reason: string; status: string; asked_by: string; error: string | null }> };
  cancel: { fee_cents: number; refund_cents: number; paid_cents: number }; refund_limit_cents: number; manual_limit_cents: number | null;
  to_invoice_cents: number; hand_back_cents: number; over_cents?: number; kept?: Array<{ id: string; cents: number; left_cents: number; note: string; at: string; changed_why: string | null }>; not_emailed: boolean; history: Array<{ summary: string; at: string }>;
  weather: { why: string; summary: string | null; next: string | null } | null;
  booked_anyway?: { reason: string; by: string | null } | null; steps?: Step[] | null; file_hold?: { id: string; reason: string; by: string | null; at: string } | null;
  ready: ReadyLine[] | null; clash: string | null; free: Array<{ id: string; name: string; why: string | null; next: { date: string; start: string } | null }> | null;
  notes_crew: Array<{ body: string; at: string; by: string | null; crew: boolean }>; clock: Array<{ in: string; out: string | null; minutes: number | null; at_in: boolean; at_out: boolean }>;
  series: { id: string; number: string; every_weeks: number; next_on: string; until_on: string | null; status: string } | null;
  tips: Array<{ id: string; number: string; amount_cents: number; source: string; paid_at: string; shares: Array<{ kind: string; who: string; cents: number }> }>;
  claims: Array<{ id: string; number: string; reported_by: string; description: string; amount_cents: number | null; liable: string; status: string; resolution: string | null; photos: number; photos_needed: number; items: Ev[] }>;
  photos: Array<{ id: string; kind: string; at: string }>; fee_defaults: { no_show: number; lockout: number; hour: number }; data_checks: Issue[];
  disputes: Array<{ id: string; number: string; status: string; due_at: string | null }>;
}
interface Subs {
  default_payout_cents: number; net_cents: number; margin_pct: number; payout_cents: number | null;
  matching: Array<{ id: string; name: string; payout_cents?: number; rating: number | null; review_count: number | null; open_flags: number }>;
  offers: Array<{ id: string; company: string; mode: string; status: string; payout_cents: number; expires_at: string; reason: string | null; created_at: string }>;
  issues: Array<{ id: string; company: string; kind: string; body: string; status: string; answer: string | null; created_at: string }>;
  photos: Array<{ kind: string; key: string }>; rating: { stars: number; note: string | null } | null; client_rating: { stars: number; note: string | null } | null;
  payout: { payout_cents: number; status: string; kept_cents: number } | null; checklist: string[]; ticked: Record<string, boolean>;
}

/** The site's JobSubs: offer the job, see the answers, take it back, answer the company's problems, check the photos
 *  and checklist, rate the work, record a quality flag. */
function JobSubs({ job, dispatch, reload }: { job: Job; dispatch: boolean; reload: () => void }) {
  const r = useRead<Subs>('job_subs', { id: job.id }); const s = r.data;
  const done = () => { r.reload(); reload(); };
  if (!s) return <Section title="Subcontractor"><P quiet>{r.error ?? 'Loading.'}</P></Section>;
  const offerable = !job.site && !job.fleet_id && ['quote_accepted', 'requested', 'scheduled', 'assigned'].includes(job.status);
  const finished = ['completed', 'invoiced', 'paid'].includes(job.status);
  return (
    <Section title="Subcontractor" right={job.crew ? <P>{job.crew}</P> : undefined}>
      {job.site ? <P quiet>Booked on the company's own partner site: the job is theirs. CleanGuys keeps the platform fee from the payout.</P> : null}
      {offerable && dispatch ? <>
        <P quiet>{`Price before tax ${dollars(s.net_cents)}. Standard payout ${dollars(s.default_payout_cents)} (CleanGuys keeps ${s.margin_pct} percent). ${s.matching.length} active compan${s.matching.length === 1 ? 'y does' : 'ies do'} this service in this area.`}</P>
        <ActForm name="offerJob" label="Offer to every matching company" hidden={{ job_id: job.id, mode: 'first_come' }} onDone={done} fields={[{ k: 'payout', label: 'Payout ($, empty for its own pay terms)', type: 'money' }]} />
        <ActForm name="offerJob" label="Offer to this company only" kind="quiet" hidden={{ job_id: job.id, mode: 'assigned' }} onDone={done} fields={[
          { k: 'fleet_id', label: 'Company', type: 'select', need: 'the company', options: [['', 'Choose a company'], ...s.matching.map((m) => [m.id, `${m.name}${m.payout_cents ? `, ${dollars(m.payout_cents)}` : ''}${m.rating ? `, ${Number(m.rating).toFixed(1)} of 5` : ''}${m.open_flags ? `, ${m.open_flags} flags` : ''}`] as const)] },
          { k: 'payout', label: 'Payout ($)', type: 'money' }]} />
      </> : null}
      {s.offers.length ? <><P>Offers</P>{s.offers.map((o) => <P key={o.id} quiet>{[o.company, o.mode === 'assigned' ? 'assigned' : 'first come', dollars(o.payout_cents), o.status.replace(/_/g, ' '), o.status === 'open' ? `until ${when(o.expires_at)}` : null, o.reason].filter(Boolean).join(' · ')}</P>)}</> : null}
      {dispatch && !job.site && (s.offers.some((o) => o.status === 'open') || (job.fleet_id && ['scheduled', 'assigned'].includes(job.status)))
        ? <ActForm name="withdrawJob" label={job.fleet_id ? 'Take the job back' : 'Close the open offers'} kind="quiet" hidden={{ job_id: job.id }} onDone={done} fields={job.fleet_id ? [{ k: 'reason', label: 'Reason the company reads', max: 300 }] : []} /> : null}
      {s.issues.length ? <><P>Problems reported</P>{s.issues.map((i) => (
        <View key={i.id} style={{ gap: space.s }}>
          <P quiet>{`${i.company} · ${i.kind.replace(/_/g, ' ')} · ${when(i.created_at)} · ${i.status}`}</P><P>{i.body}</P>{i.answer ? <P quiet>Answer: {i.answer}</P> : null}
          {i.status === 'open' && dispatch ? <ActForm name="answerIssue" label="Send the answer" hidden={{ id: i.id, job_id: job.id }} onDone={done} fields={[{ k: 'answer', label: 'Answer', max: 1000, need: 'the answer' }]} /> : null}
        </View>))}</> : null}
      {job.fleet_id ? <>
        <P>Checklist</P>
        {s.checklist.length ? s.checklist.map((c, i) => <P key={i} quiet>{s.ticked[String(i)] ? 'Done: ' : 'Not yet: '}{c}</P>) : <Empty title="No checklist." />}
        <P>Photos</P>
        {s.photos.length ? s.photos.map((p, i) => <FilePhoto key={p.key} fileKey={p.key} alt={`${p.kind} photo ${i + 1}`} />) : <Empty title="No photo yet." />}
      </> : null}
      {s.payout ? <P>{`Payout ${dollars(s.payout.payout_cents)}, CleanGuys keeps ${dollars(s.payout.kept_cents)} · ${s.payout.status.replace(/_/g, ' ')}`}</P> : null}
      {finished && job.fleet_id ? <>
        {s.client_rating ? <P>{`The client rated it ${s.client_rating.stars} of 5${s.client_rating.note ? `: ${s.client_rating.note}` : ''}.`}</P> : null}
        {dispatch ? <ActForm name="rateJob" label={s.rating ? 'Change the rating' : 'Rate the work'} kind="quiet" hidden={{ job_id: job.id }} onDone={done} fields={[
          { k: 'stars', label: 'Stars', type: 'select', init: String(s.rating?.stars ?? 5), options: [['5', '5'], ['4', '4'], ['3', '3'], ['2', '2'], ['1', '1']] },
          { k: 'note', label: 'Note', init: s.rating?.note ?? '', max: 1000 }]} /> : null}
      </> : null}
      {job.fleet_id && dispatch ? <ActForm name="flagSub" label="Record a quality flag" kind="quiet" hidden={{ job_id: job.id }} onDone={done} fields={[
        { k: 'kind', label: 'About', type: 'select', options: FLAG_KINDS }, { k: 'severity', label: 'How serious', type: 'select', options: SEVERITY }, { k: 'note', label: 'What happened', max: 1000 }]} /> : null}
    </Section>
  );
}

/** The evidence on file. The crew's job photos can stand in for new ones. */
function Evidence({ items, label }: { items: Ev[]; label: string }) {
  const photos = items.filter((e) => e.key);
  return photos.length ? <>{photos.map((e, i) => <FilePhoto key={e.id} fileKey={e.key!} alt={`${label} ${i + 1}`} />)}</> : null;
}

/** Evidence for a fee or a claim, many photos at once. They send behind the person, and the save waits for them. */
function AttachEvidence({ target, jobId, number, label, fields, quiet, onDone }: { target: { charge_id: string } | { claim_id: string }; jobId: string; number: string; label: string; fields: F[]; quiet?: boolean; onDone: () => void }) {
  const [kind, id] = Object.entries(target)[0] as [string, string]; const group = `evidence:${id}`;
  useArrived(group, onDone);
  const act: typeof staff.act = async (name, p) => {
    const jobs = uploads.group(group);
    // a second press while the first save is on its way would attach the same photos again
    if (saveOnItsWay(uploads.finishes, group)) return { ok: false, code: 'refused', error: 'These photos save by themselves. You can carry on.' };
    if (jobs.some((x) => x.state === 'refused')) return { ok: false, code: 'refused', error: 'One photo was not sent. Press Retry or Remove on it first.' };
    if (uploads.unsent(group)) {
      return uploads.finishWhenSent({ group, kind: 'evidence', args: { role: 'staff', ...p }, label: `Evidence for ${number}`, href: `/staff/jobs/${jobId}` })
        ? { ok: true, data: { message: LATER } } : { ok: false, code: 'auth', error: uploads.words.signIn };
    }
    const r = await staff.act(name, jobs.length ? { ...p, uploads: uploads.results(group).map((x) => String(x.upload)) } : p);
    if (r.ok) uploads.clear(group);
    return r;
  };
  return (
    <View style={{ gap: space.s }}>
      <MultiPhoto box={uploads} group={group} sender="evidence" args={{ role: 'staff', kind, id }} max={8} maxMb={10} label="Photos (up to 8)" />
      <ActForm name="attachEvidence" label={label} kind={quiet ? 'quiet' : 'primary'} hidden={{ job_id: jobId, ...target }} onDone={onDone} fields={fields} act={act} />
    </View>
  );
}

export function StaffJob({ params }: ScreenProps) {
  const id = params.id ?? '';
  const me = useMe(); const go = useGo(); const openPath = useOpen();
  const r = useRead<Job | null>('job', { id }); const j = r.data;
  const [showFree, setShowFree] = useState(false); const [day, setDay] = useState('');
  if (!j) return <Page title="Job" loading={r.loading} error={r.error ?? (r.loading ? null : 'That job was not found.')} reload={r.reload} />;
  const role = me?.role ?? null;
  const ok = (...roles: Array<'sales' | 'dispatch' | 'finance'>) => can(role, ...roles);
  const owed = j.money.invoices.filter((i) => !['paid', 'void'].includes(i.status));
  const cards = j.money.payments.filter((p) => p.kind === 'charge' && p.status === 'succeeded' && p.captured_cents > p.refunded_cents);
  const where = [j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ');
  const done = () => r.reload();
  const photoBox: F[] = j.photos.length ? [{ k: 'all_job_photos', label: `Use the crew's ${j.photos.length} job photos`, type: 'switch' }] : [];
  const fees = j.money.charges.filter((c) => c.evidence_status !== 'not_required');
  return (
    <Page title={`Job ${j.job_number}`} sub={`${j.client?.name ?? 'Client'} · ${j.service} · ${where || 'No address'}`}>
      <DataChecks issues={j.data_checks ?? []} who={j.client?.name ?? 'this client'} />
      {j.ready && !j.site ? <Ready lines={j.ready} what="this job" open={(href) => (href.startsWith(`/staff/jobs/${id}`) || (href.startsWith('/staff/quotes/') && !ok('sales')) ? null : openPath(href))} /> : null}
      <Section title="Booking" right={<Pill value={j.status} />} i={0}>
        <Facts rows={[
          ['Date', j.date ? longDay(j.date) : j.preferred_date ? `Not set (client asks for ${longDay(j.preferred_date)})` : 'Not set'],
          ['Crew', j.crew ?? 'Not assigned'],
          ['Quote', j.quote ? (ok('sales') ? <Go title={j.quote.number} onPress={() => go('StaffQuote', { id: j.quote!.id })} /> : j.quote.number) : 'None'],
          ['Agreement', j.quote?.signed_at ? `Signed ${when(j.quote.signed_at)}` : j.quote?.booked_by ? `Booked by ${j.quote.booked_by}: ${j.quote.book_reason}` : 'Not signed']]} />
        {where ? <Button kind="quiet" title="Open in maps" onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(where)}`)} /> : null}
        {j.weather ? <Flag title="Weather on the day">
          <P>{`${upper(j.weather.why)}.${j.weather.summary ? ` ${j.weather.summary}` : ''}`}</P>
          {ok('dispatch') ? j.weather.next ? day === j.weather.next ? <P>{`${shortDay(day)} is in the form below. Save it to move the job.`}</P> : <Button kind="quiet" title={`Offer another day: ${shortDay(j.weather.next)}`} onPress={() => setDay(j.weather!.next!)} /> : <P>No fine day with this crew available in the forecast yet.</P> : null}
          <WeatherSource />
        </Flag> : null}
        {!j.address?.line1?.trim() && !['completed', 'invoiced', 'paid', 'cancelled'].includes(j.status) && ok('dispatch') ? <>
          <P>No street address yet. The client is told that the visit is booked once it is saved.</P>
          <ActForm name="saveJobAddress" label="Save the address" hidden={{ job_id: j.id }} onDone={done} fields={[
            { k: 'line1', label: 'Street address', max: 160, need: 'the street address' }, { k: 'city', label: 'City', max: 80, init: j.address?.city ?? '' }, { k: 'postal', label: 'Postal code', max: 10, init: j.address?.postal ?? '' }]} />
        </> : null}
        {['requested', 'quote_accepted', 'scheduled', 'assigned'].includes(j.status) && ok('dispatch') ? <>
          <ActForm key={day} name="scheduleJob" guide="job-schedule" label={j.date ? 'Save the new schedule' : 'Schedule the job'} hidden={{ job_id: j.id }} freeTimes={{ id: j.id }} onDone={done} fields={[
            { k: 'fleet_id', label: 'Crew', type: 'select', init: j.fleet_id ?? '', options: [['', 'Choose a crew'], ...j.crews.map((c) => [c.id, c.name] as const)] },
            { k: 'date', label: 'Date', type: 'date', init: day || (j.date ?? j.preferred_date ?? '') }, { k: 'start', label: 'Arrives from', type: 'time', init: j.start?.slice(0, 5) ?? '' },
            { k: 'end', label: 'Until', type: 'time', init: j.end?.slice(0, 5) ?? '' }, ...BOOK_ANYWAY, { k: 'tell', label: 'Tell the client by email', type: 'switch', init: true }]} />
          <P quiet>The client is emailed the crew and the window, and gets a reminder the evening before. A crew that is not available is refused unless you turn on Book anyway and write why.</P>
        </> : null}
        {j.clash ? <Note kind="bad">Calendar clash: {j.clash}</Note> : null}
        {j.booked_anyway ? <P>{`Booked anyway${j.booked_anyway.by ? ` by ${j.booked_anyway.by}` : ''}: ${j.booked_anyway.reason}`}</P> : null}
        {j.free?.length && ok('dispatch', 'sales') ? <>
          <Button kind="quiet" title={`Who is available (${j.free.filter((c) => !c.why).length} of ${j.free.length} available)`} onPress={() => setShowFree(!showFree)} />
          {showFree ? j.free.map((c) => <P key={c.id}>{`${c.name}: ${c.why ? `${c.why}${c.next ? `; next available ${longDay(c.next.date)} at ${slot(c.next.start)}` : ''}` : 'available'}`}</P>) : null}
        </> : null}
        {j.cancel_reason ? <P>Cancelled by {j.cancelled_by}: {j.cancel_reason}</P> : null}
        {j.lines.map((l, i) => <P key={i}>{`${l.label} · ${dollars(l.total_cents)}`}</P>)}
      </Section>
      <JobSubs job={j} dispatch={ok('dispatch')} reload={done} />
      <Section title="Change requests" i={1}>
        {(j.proposals ?? []).map((d) => (
          <View key={d.id} style={{ gap: space.s }}>
            <P>{`We asked for ${longDay(d.new_date)} · ${when(d.created_at)}`}</P><Pill value={d.status} />
            {d.note ? <P quiet>{d.note}</P> : null}{d.answer ? <P quiet>They wrote: {d.answer}</P> : null}
            {d.status === 'waiting' && ok('dispatch') ? <ActForm name="withdrawDate" label="Take it back" kind="quiet" hidden={{ job_id: j.id }} onDone={done} /> : null}
          </View>))}
        {!j.site && j.date && ['quote_accepted', 'scheduled', 'assigned'].includes(j.status) && ok('dispatch') && !(j.proposals ?? []).some((d) => d.status === 'waiting') ? <ActForm name="proposeDate" label="Ask the client for another day" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
          { k: 'date', label: 'New date', type: 'date', need: 'the new date' }, { k: 'note', label: 'Why (the client reads it)', max: 500 }]} /> : null}
        {j.changes.length === 0 ? <Empty title="The client has not asked for a change." /> : j.changes.map((c) => (
          <View key={c.id} style={{ gap: space.s }}>
            <P>{`${c.kind === 'reschedule' ? `New date: ${longDay(c.new_date)}` : `${c.hours} added hours`} · ${when(c.created_at)}`}</P><Pill value={c.status} />
            {c.note ? <P quiet>{c.note}</P> : null}{c.answer ? <P quiet>Answer: {c.answer}</P> : null}
            {c.status === 'waiting' && ok('dispatch') ? <ActForm name="answerChange" label="Send the answer" hidden={{ id: c.id, job_id: j.id }} onDone={done} fields={[
              { k: 'answer', label: 'Answer', type: 'select', options: [['approve', 'Approve'], ['decline', 'Decline']] }, { k: 'note', label: 'Note for the client (needed to decline)', max: 500 }, ...(c.kind === 'reschedule' ? BOOK_ANYWAY : [])]} /> : null}
          </View>))}
      </Section>
      <Section title="Money" i={2}>
        <Facts rows={[['Total with HST', dollars(j.money.total_cents)], ['Paid', dollars(j.money.paid_cents)], ['Left to pay', j.money.balance_cents < 0 ? `Nothing: ${dollars(-j.money.balance_cents)} too much was paid` : dollars(j.money.balance_cents)]]} />
        {j.not_emailed && j.status !== 'cancelled' && ok('dispatch', 'finance') ? <><P>A change of this job was not emailed to the client.</P><ActForm name="tellJob" label="Email it now" hidden={{ job_id: j.id }} onDone={done} /></> : null}
        <P>Payments</P>
        {j.money.payments.length ? j.money.payments.map((p) => <P key={p.id} quiet>{[when(p.created_at), dollars(p.amount_cents), p.kind === 'manual' ? p.method : p.card ?? 'card', p.status.replace(/_/g, ' '), p.refunded_cents ? `refunded ${dollars(p.refunded_cents)}` : null, p.error, p.reference, p.from_bank ? 'from its bank email' : null].filter(Boolean).join(' · ')}</P>) : <Empty title="No payment yet." />}
        {ok('finance') ? <FixPayment job={j.id} payments={j.money.payments.filter((p) => p.can_fix)} onDone={done} /> : null}
        <P>Invoices</P>
        {j.money.invoices.length ? j.money.invoices.map((i) => <P key={i.id} quiet>{[i.number, dollars(i.amount_cents), i.status.replace(/_/g, ' '), i.due_date ? `due ${shortDay(i.due_date)}` : null].filter(Boolean).join(' · ')}</P>) : j.money.on_invoice ? <Go title={`On the monthly invoice ${j.money.on_invoice.number}`} status={j.money.on_invoice.status} onPress={() => go('StaffInvoices', { on: j.money.on_invoice!.id })} /> : <Empty title="No invoice yet." />}
        {j.money.charges.length ? <><P>Price changes</P>{j.money.charges.map((c) => <P key={c.id} quiet>{`${c.label} · ${c.amount_cents < 0 ? `minus ${dollars(-c.amount_cents)} and ${dollars(-c.tax_cents)} HST` : `${dollars(c.amount_cents)} plus ${dollars(c.tax_cents)} HST`}${c.invoiced ? ' · invoiced' : ''}${c.emailed ? '' : ' · not emailed'}${c.evidence_status === 'needs_evidence' ? ' · blocked: waiting for evidence' : c.evidence_status === 'overridden' ? ' · evidence overridden by an Admin' : ''}`}</P>)}</> : null}
        {j.money.refunds.length ? <><P>Refunds</P>{j.money.refunds.map((x) => <P key={x.id} quiet>{[dollars(x.amount_cents), x.reason, x.asked_by, x.status.replace(/_/g, ' '), x.error].filter(Boolean).join(' · ')}</P>)}</> : null}
        {j.hand_back_cents > 0 && ok('finance') ? <><P>{`Too much was paid, or the price went down after a payment by hand. Send ${dollars(j.hand_back_cents)} back by e-Transfer or cash, then record it here.`}</P><ActForm name="gaveBack" label={`I gave back ${dollars(j.hand_back_cents)}`} hidden={{ job_id: j.id, amount: (j.hand_back_cents / 100).toFixed(2) }} onDone={done} /></> : null}
        {(j.kept ?? []).map((k) => <P key={k.id} quiet>{`${dollars(k.cents)} kept as credit · ${k.note}${k.changed_why ? ` · ${k.left_cents ? `${dollars(k.left_cents)} left` : 'ended'}: ${k.changed_why}` : ''}`}</P>)}
        {ok('finance') ? (j.kept ?? []).filter((k) => k.left_cents > 0).map((k) => <ActForm key={k.id} name="endCredit" label={`End the credit of ${dollars(k.left_cents)}`} kind="quiet" hidden={{ job_id: j.id, id: k.id }} onDone={done} fields={[{ k: 'note', label: 'Why it ends', max: 300, need: 'why the credit ends' }]} />) : null}
        {(j.over_cents ?? 0) > 0 && ok('finance') ? <ActForm name="keepCredit" label="Keep it as credit" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
          { k: 'amount', label: 'Kept for a next job ($)', type: 'money', init: ((j.over_cents ?? 0) / 100).toFixed(2), need: 'the amount' }, { k: 'note', label: 'What the client agreed to', max: 300, need: 'what the client agreed to' }]} /> : null}
        {j.status !== 'cancelled' && ok('dispatch', 'finance') && j.to_invoice_cents > 0 ? <ActForm name="makeInvoice" label={`Invoice the ${dollars(j.to_invoice_cents)} left`} hidden={{ job_id: j.id }} onDone={done} /> : null}
        {j.status !== 'cancelled' && ok('dispatch', 'finance') ? <ActForm name="addCharge" label="Change the price" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
          { k: 'kind', label: 'Change', type: 'select', options: [['extra', 'Add to the price'], ['less', 'Take off the price']] }, { k: 'label', label: 'What for (the client reads it)', max: 120, need: 'what it is for' }, { k: 'amount', label: 'Price before tax ($)', type: 'money', need: 'the price' }, { k: 'tell', label: 'Tell the client by email', type: 'switch', init: true }]} /> : null}
        {j.status !== 'cancelled' && ok('finance') && j.money.balance_cents > 0 ? <>
          <ActForm name="recordPayment" label="Record the payment" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
            { k: 'amount', label: 'Received ($)', type: 'money', need: 'the amount' }, ...whichInvoice('invoice_id', owed), { k: 'method', label: 'How', type: 'select', options: METHODS }, { k: 'note', label: 'Note', max: 200 }, ANYWAY]} />
          <NoTransfer hidden={{ job_id: j.id }} open={owed} onDone={done} />
          {j.manual_limit_cents ? <P quiet>Your role can record up to {dollars(j.manual_limit_cents)} at a time.</P> : null}
        </> : null}
        {ok('finance') && cards.length ? <>
          <ActForm name="askRefund" label="Refund" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
            { k: 'payment_id', label: 'Card payment', type: 'select', options: cards.map((p) => [p.id, `${p.reference} · ${dollars(p.captured_cents - p.refunded_cents)} left`] as const) },
            { k: 'amount', label: 'Amount ($)', type: 'money', need: 'the amount' }, { k: 'reason', label: 'Why', max: 300, need: 'the reason' }]} />
          <P quiet>Up to {dollars(j.refund_limit_cents)} goes at once; more waits for an Admin who did not ask for it.</P>
        </> : null}
      </Section>
      <Section title="Client" i={3}>
        {j.client ? <><P>{j.client.name ?? 'No name'}</P>
          <Button kind="quiet" title={j.client.email} onPress={() => Linking.openURL(`mailto:${j.client!.email}`)} />
          <PhoneNumber value={j.client.phone} kind="job" id={j.id} none="No phone" />{j.rewards ? <P>{staffTierLine(j.rewards)}</P> : null}
          {j.client.person ? <><Go title="Open the conversation" onPress={() => go('StaffInbox', { id: j.client!.person! })} /><Go title="Messages and history" onPress={() => go('StaffHistory', { id: j.client!.person! })} /></> : null}</> : <Empty title="No client record." />}
        {j.alt_contact ? <><P>{`Lets the crew in: ${j.alt_contact.name}`}</P>{j.alt_contact.phone ? <PhoneNumber value={j.alt_contact.phone} kind="job" id={j.id} n={1} /> : null}</> : null}
      </Section>
      {j.steps ? <Section title="Steps of the day" i={4}>
        {j.steps.length ? j.steps.map((s) => <View key={s.step}><P>{`${STEP_WORDS[s.step] ?? s.step} · ${when(s.at)}`}</P>{s.by ? <P quiet>{`Put right by ${s.by}: ${s.reason}`}</P> : null}</View>) : <P quiet>The crew has not started yet.</P>}
        {ok('dispatch') && !['invoiced', 'paid', 'cancelled'].includes(j.status) ? <>
          <ActForm key={j.status} name="fixStep" label="Put a step right" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
            { k: 'to', label: 'What to change', type: 'select', init: '', need: 'what to change', options: [['', 'Choose'], ...stepChoices(j.status, j.steps)] },
            { k: 'date', label: 'Day it happened (empty: now)', type: 'date' }, { k: 'time', label: 'Time it happened', type: 'time' },
            { k: 'reason', label: 'Why', max: 300, need: 'why' }, { k: 'tell', label: 'Tell the crew, and the client when it is news', type: 'switch' }]} />
          <P quiet>Nobody is told unless you turn it on. Taking back done also takes back a crew payout that nobody approved yet; once it is approved, the job stays done.</P></> : null}
      </Section> : null}
      <Section title="Repeat visits" i={4}>
        {j.series ? <>
          <P>{`${j.series.number}: every ${j.series.every_weeks === 1 ? 'week' : `${j.series.every_weeks} weeks`}, next ${longDay(j.series.next_on)}${j.series.until_on ? `, until ${longDay(j.series.until_on)}` : ''}`}</P><Pill value={j.series.status} />
          {ok('finance') ? <Go title="Billing of these visits" onPress={() => go('StaffInvoices', { view: 'repeat', on: j.series!.id })} /> : null}
          {ok('dispatch') && j.series.status !== 'ended' ? <>
            {j.series.status === 'active' ? <ActForm name="setSeries" label="Pause" kind="quiet" hidden={{ id: j.series.id, status: 'paused', job_id: j.id }} onDone={done} /> : <ActForm name="setSeries" label="Resume" kind="quiet" hidden={{ id: j.series.id, status: 'active', job_id: j.id }} onDone={done} />}
            <ActForm name="setSeries" label="End the repeat" kind="quiet" hidden={{ id: j.series.id, status: 'ended', job_id: j.id }} onDone={done} />
          </> : null}
        </> : ok('dispatch') && j.status !== 'cancelled' && !j.site ? <ActForm name="repeatJob" label="Repeat this job" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
          { k: 'every_weeks', label: 'Every (weeks)', type: 'select', init: '4', options: [1, 2, 3, 4, 6, 8, 12, 26, 52].map((w) => [String(w), String(w)] as const) }, { k: 'until', label: 'Last date (optional)', type: 'date' }]} />
          : <Empty title="This job does not repeat." />}
      </Section>
      <Section title="Tips" i={5}>
        {j.tips.length ? j.tips.map((t) => <View key={t.id}><P>{`${dollars(t.amount_cents)} · ${t.source} · ${when(t.paid_at)}`}</P><P quiet>{t.shares.map((s) => `${s.who} ${dollars(s.cents)}`).join(' · ')}</P></View>) : <P quiet>No tip yet.</P>}
        {ok('dispatch', 'finance') && ['in_progress', 'completed', 'invoiced', 'paid'].includes(j.status) ? <ActForm name="recordTip" label="Record the tip" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
          { k: 'amount', label: 'Tip ($)', type: 'money', need: 'the tip' }, { k: 'method', label: 'Paid by', type: 'select', options: [['cash', 'Cash'], ['etransfer', 'E-transfer']] }]} /> : null}
      </Section>
      <Section title="Crew notes and hours" i={6}>
        {j.clock.length ? j.clock.map((c, i) => <P key={i}>{`In ${when(c.in)}${c.at_in ? ' (place kept)' : ''}${c.out ? ` · out ${when(c.out)} · ${c.minutes ?? 0} min` : ' · still clocked in'}`}</P>) : <P quiet>No clock yet.</P>}
        {j.notes_crew.map((x, i) => <View key={i}><P quiet>{`${x.by ?? (x.crew ? 'Crew' : 'Dispatch')} · ${when(x.at)}`}</P><P>{x.body}</P></View>)}
        {ok('dispatch') ? <ActForm name="addJobNote" label="Add the note" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[{ k: 'body', label: 'Note for the crew', type: 'area', max: 2000, need: 'the note' }]} /> : null}
      </Section>
      {ok('dispatch', 'finance') ? <Section title="Keep the files" i={7}>
        {j.file_hold ? <P>{`On hold: nothing of this job is deleted. ${j.file_hold.reason} · ${j.file_hold.by ?? 'Staff'} · ${when(j.file_hold.at)}. An Admin ends it on Files kept.`}</P>
          : <ActForm name="holdFiles" label="Put a hold on the files" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[{ k: 'reason', label: 'Why (a lawyer, an insurer, a case you expect)', max: 300, need: 'why' }]} />}
      </Section> : null}
      <Section title="To do" i={7}>{j.todos.length ? j.todos.map((t) => <P key={t.id}>{t.done_at ? 'Done: ' : ''}{t.title}</P>) : <Empty title="Nothing open." />}</Section>
      {j.status !== 'cancelled' && ok('dispatch', 'finance') ? (
        <Section title="Fees and their evidence" i={8}>
          <P quiet>A no-show, lockout or extra time fee is billed only once its evidence is attached. Until then it stays off every invoice and the client is not told.</P>
          {fees.length === 0 ? <Empty title="No fee on this job." /> : fees.map((c) => (
            <Card key={c.id}>
              <P>{`${c.label} · ${dollars(c.amount_cents)}`}</P><Pill value={c.evidence_status} />
              {c.evidence ? <P quiet>{`${c.evidence.how} On file: ${c.evidence.photos} ${c.evidence.photos === 1 ? 'photo' : 'photos'}${c.evidence.items.filter((e) => e.kind === 'note').map((e) => ` · "${e.note}"`).join('')}.`}</P> : null}
              <Evidence items={c.evidence?.items ?? []} label={`Evidence photo of ${c.label}`} />
              {c.override_reason ? <P quiet>Admin override: {c.override_reason}</P> : null}
              {c.evidence_status === 'needs_evidence' ? <>
                <Note kind="warn">Blocked. Still needed: {c.evidence?.missing.join('; ')}.</Note>
                <AttachEvidence target={{ charge_id: c.id }} jobId={j.id} number={j.job_number} label="Attach the evidence" onDone={done} fields={[...photoBox, { k: 'note', label: 'What happened', type: 'area', max: 1000 }]} />
                <ActForm name="removeFee" label="Remove this fee" kind="quiet" hidden={{ job_id: j.id, charge_id: c.id }} onDone={done} />
                {role === 'admin' ? <ActForm name="overrideEvidence" label="Bill it without the evidence" kind="quiet" hidden={{ job_id: j.id, charge_id: c.id }} onDone={done} fields={[{ k: 'reason', label: 'Reason (kept in the audit log)', max: 500, need: 'the reason' }]} /> : null}
              </> : null}
            </Card>))}
          <ActForm name="addFee" label="Add the fee" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
            { k: 'kind', label: 'Fee', type: 'select', options: [['no_show', `No-show (${dollars(j.fee_defaults.no_show)})`], ['lockout', `Lockout (${dollars(j.fee_defaults.lockout)})`], ['extra_time', `Extra time (${dollars(j.fee_defaults.hour)} an hour)`]] },
            { k: 'minutes', label: 'Extra minutes', type: 'int', max: 3 }, { k: 'amount', label: 'Fee in dollars, if different', type: 'money' }, { k: 'note', label: 'What happened', max: 1000 }]} />
        </Section>) : null}
      {ok('dispatch', 'finance') ? (
        <Section title="Damage claims" i={9}>
          {j.claims.length === 0 ? <Empty title="No damage claim on this job." /> : j.claims.map((d) => (
            <Card key={d.id}>
              <P>{`${d.number} · reported by ${d.reported_by === 'crew' ? 'the crew' : d.reported_by === 'client' ? 'the client' : 'staff'} · ${d.photos} of ${d.photos_needed} photos`}</P><Pill value={d.status} />
              <P>{d.description}</P>
              <Evidence items={d.items} label={`Photo of claim ${d.number}`} />
              {d.status === 'open' ? <>
                <AttachEvidence target={{ claim_id: d.id }} jobId={j.id} number={d.number} label="Save the photos" quiet onDone={done} fields={photoBox} />
                <ActForm name="decideClaim" label="Decide the claim" hidden={{ job_id: j.id, id: d.id }} onDone={done} fields={[
                  { k: 'liable', label: 'Who is liable', type: 'select', options: [['client', 'The client (adds a damage fee)'], ['crew', 'The crew'], ['company', 'CleanGuys'], ['nobody', 'Nobody']] },
                  { k: 'amount', label: 'Cost ($)', type: 'money', init: d.amount_cents ? (d.amount_cents / 100).toFixed(2) : '' }, { k: 'resolution', label: 'Outcome', max: 1000 },
                  ...(role === 'admin' ? [{ k: 'override_reason', label: 'Admin only: reason to decide without the photos', max: 500 }] : [])]} />
              </> : <P quiet>{`Liable: ${d.liable === 'company' ? 'CleanGuys' : d.liable}${d.amount_cents ? ` · ${dollars(d.amount_cents)}` : ''}. ${d.resolution ?? ''}`}</P>}
            </Card>))}
          <ActForm name="openClaim" label="Open a claim" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[
            { k: 'reported_by', label: 'Reported by', type: 'select', options: [['client', 'The client'], ['crew', 'The crew'], ['staff', 'Staff']] },
            { k: 'amount', label: 'Estimated cost ($)', type: 'money' }, { k: 'description', label: 'What was damaged, where, and how it was noticed', type: 'area', max: 2000, need: 'what was damaged' }]} />
        </Section>) : null}
      {ok('finance') ? (
        <Section title="Disputes" i={10}>
          {j.disputes.length ? j.disputes.map((x) => <Go key={x.id} title={x.number} detail={`${x.status.replace(/_/g, ' ')}${x.due_at ? ` · due ${when(x.due_at)}` : ''}`} onPress={() => go('StaffDispute', { id: x.id })} />)
            : <P quiet>A card dispute opens here by itself. For an e-transfer or cash dispute, or small claims, open one and print its evidence pack.</P>}
          <ActForm name="openDispute" label="Open a dispute" kind="quiet" hidden={{ job_id: j.id }} onDone={(d) => { done(); if (d.id) go('StaffDispute', { id: d.id }); }} fields={[
            { k: 'variant', label: 'Kind', type: 'select', options: [['etransfer_cash', 'E-transfer or cash'], ['small_claims', 'Small claims'], ['payout', 'Payout dispute'], ['card', 'Card (by hand)']] },
            { k: 'reason', label: 'About', max: 60 }, { k: 'amount', label: 'Sum in dispute ($)', type: 'money' }, { k: 'due', label: 'Answer due', type: 'date' }]} />
        </Section>) : null}
      {['quote_accepted', 'requested', 'scheduled', 'assigned', 'en_route', 'in_progress'].includes(j.status) && ok('dispatch') ? (
        <Section title="Cancel this job" i={11}>
          <P quiet>The client is emailed and texted, and everything paid ({dollars(j.cancel.paid_cents)}) goes to Finance to refund.</P>
          <ActForm name="cancelJobStaff" label="Cancel the job" kind="quiet" hidden={{ job_id: j.id }} onDone={done} fields={[{ k: 'reason', label: 'Reason the client reads', max: 300, need: 'the reason' }]} />
        </Section>) : null}
      <Section title="History" i={12}>{j.history.length ? j.history.map((h, i) => <P key={i} quiet>{`${h.summary} · ${when(h.at)}`}</P>) : <Empty title="Nothing yet." />}</Section>
    </Page>
  );
}
