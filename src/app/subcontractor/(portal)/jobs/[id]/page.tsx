import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { WeatherSource } from '@/features/staff-ops/WeekGrid';
import { ISSUE_KINDS, subFile } from '@/features/subs/labels';
import { directions } from '@/lib/maps';
import { dollars, longDay } from '@/lib/money';
import { addJobPhoto, addSubNote, answerOffer, clockJob, reportIssue, saveChecklist, setJobStatus } from '@/server/actions/sub';
import { ClockForm } from '@/features/subs/ClockForm';
import { subCall } from '@/server/sub';

interface Job {
  id: string; job_number: string; status: string; service: string; city: string | null; area?: string | null; date: string | null; start: string | null; end: string | null; payout_cents: number | null; site: boolean; mine: boolean;
  offer_id?: string; mode?: string; offer_payout_cents?: number; expires_at?: string;
  address?: string; client?: string | null; client_phone?: string | null; alt_contact?: { name: string; phone: string | null } | null; notes?: string | null; access_notes?: string | null; lines?: Array<{ label: string; quantity: number }>;
  checklist: string[]; ticked?: Record<string, boolean>; photos?: Array<{ id: string; kind: string; key: string }>;
  issues?: Array<{ id: string; kind: string; body: string; status: string; answer: string | null; created_at: string }>;
  weather?: { why: string; summary: string | null } | null;
  clocked_in?: string | null; minutes?: number; job_notes?: Array<{ body: string; at: string; from: 'you' | 'dispatch' }>;
}
const input = 'mt-1 block min-h-12 w-full rounded-md border border-slate-300 bg-white px-2';
const NEXT: Record<string, Array<[string, string]>> = { scheduled: [['en_route', 'On my way'], ['in_progress', 'Start the job']], assigned: [['en_route', 'On my way'], ['in_progress', 'Start the job']], en_route: [['in_progress', 'Start the job']], in_progress: [['completed', 'Job done']] };

// One job on a phone, on site: an offer to answer, or the job's day: the address, the checklist, before and after
// photos, the status buttons, and a way to tell Dispatch about a problem.
export default async function SubJob({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const j = await subCall<Job | null>('sub_job', { id });
  if (!j) notFound();
  const open = ['scheduled', 'assigned', 'en_route', 'in_progress'].includes(j.status);
  const photos = j.photos ?? [];
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/subcontractor/jobs" className="text-teal-800 underline">Jobs</Link> / {j.job_number}</p>
      <PageTitle title={`${j.service} on ${longDay(j.date)}`} sub={j.mine ? `Job ${j.job_number}${j.site ? ', from your site' : ''}` : `An offer in ${j.area ?? j.city ?? 'your area'}`} />
      <div className="space-y-6">
        {!j.mine ? (
          <Card title="The offer">
            <p className="text-sm">Payout <span className="font-semibold">{dollars(j.offer_payout_cents)}</span> · {j.mode === 'assigned' ? 'offered to your company' : 'the first company to accept takes it'} · open until {when(j.expires_at)}.</p>
            <p className="mt-2 text-sm text-slate-700">The full address and the client's first name show once you accept.</p>
            {j.checklist.length ? <><h3 className="mt-4 text-sm font-bold">What the job needs</h3><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{j.checklist.map((c, i) => <li key={i}>{c}</li>)}</ul></> : null}
            <div className="mt-4 flex flex-wrap gap-4">
              <ActionForm action={answerOffer} label="Accept the job" hidden={{ offer_id: j.offer_id!, accept: 'yes', job_id: j.id }} />
              <ActionForm action={answerOffer} label="Decline" tone="quiet" hidden={{ offer_id: j.offer_id!, accept: 'no', job_id: j.id }}>
                <label className="text-sm font-semibold">Why (optional)<input name="reason" maxLength={300} className={`${input} w-56`} /></label>
              </ActionForm>
            </div>
          </Card>
        ) : (
          <>
            <Card title="Where and when" action={<Pill value={j.status} />}>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-slate-700">Address</dt><dd className="font-semibold">{j.address || j.city}{j.address ? <><br /><a className="inline-flex min-h-11 items-center underline" href={directions([j.address])} target="_blank" rel="noopener">Directions</a></> : null}</dd></div>
                <div><dt className="text-slate-700">Arrive</dt><dd className="font-semibold">{longDay(j.date)}{j.start ? `, ${j.start.slice(0, 5)}${j.end ? ` to ${j.end.slice(0, 5)}` : ''}` : ''}</dd></div>
                <div><dt className="text-slate-700">Client</dt><dd className="font-semibold">{j.client || 'The client'}{j.client_phone ? <> · <a className="underline" href={`tel:${j.client_phone}`}>Call</a></> : null}</dd></div>
                {j.alt_contact ? <div><dt className="text-slate-700">Lets you in</dt><dd className="font-semibold">{j.alt_contact.name}{j.alt_contact.phone ? <> · <a className="underline" href={`tel:${j.alt_contact.phone}`}>Call</a></> : null}</dd></div> : null}
                <div><dt className="text-slate-700">Your payout</dt><dd className="font-semibold">{j.payout_cents ? dollars(j.payout_cents) : j.site ? 'Price before tax less the platform fee' : 'As offered'}</dd></div>
              </dl>
              {j.weather ? <div className="mt-3 space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-testid="job-weather"><p><span className="font-semibold">Weather on the day:</span> {j.weather.why}. Dispatch see this too. Not safe to work? Tell them below.</p><WeatherSource /></div> : null}
              {j.lines?.length ? <ul className="mt-3 space-y-1 text-sm">{j.lines.map((l, i) => <li key={i}>{l.label}{Number(l.quantity) !== 1 ? ` x ${Number(l.quantity)}` : ''}</li>)}</ul> : null}
              {j.notes ? <p className="mt-3 whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm">{j.notes}</p> : null}
              {j.access_notes ? <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="access-notes"><p className="font-semibold">Getting in</p><p className="whitespace-pre-wrap">{j.access_notes}</p><p className="mt-1 text-slate-700">For your crew only. It goes away when the job is done.</p></div> : null}
              {open && NEXT[j.status] ? <div className="mt-4 flex flex-wrap gap-3">{NEXT[j.status]!.map(([to, label]) => <ActionForm key={to} action={setJobStatus} label={label} tone={to === 'completed' ? 'primary' : 'quiet'} hidden={{ id: j.id, status: to }} />)}</div> : null}
              {j.status === 'in_progress' ? <p className="mt-2 text-xs text-slate-700">Job done needs at least one before photo, one after photo and every checklist line ticked.</p> : null}
            </Card>
            <Card title="Clock and notes">
              <p className="mb-3 text-sm">{j.clocked_in ? `Clocked in at ${when(j.clocked_in)}.` : j.minutes ? `${Math.floor(j.minutes / 60)} h ${j.minutes % 60} min on this job.` : 'Clock in when you arrive and out when you leave.'}</p>
              {open ? <ClockForm action={clockJob} id={j.id} mode={j.clocked_in ? 'out' : 'in'} /> : null}
              {(j.job_notes ?? []).length ? <ul className="mt-4 space-y-2 text-sm">{j.job_notes!.map((n, i) => <li key={i}><span className="text-slate-700">{n.from === 'you' ? 'You' : 'Dispatch'} · {when(n.at)}</span><br />{n.body}</li>)}</ul> : null}
              <div className="mt-4"><ActionForm action={addSubNote} label="Send the note" tone="quiet" hidden={{ id: j.id }}>
                <label className="w-full text-sm font-semibold">Note for Dispatch<textarea name="body" required minLength={2} maxLength={2000} rows={2} className={`${input} w-full py-2`} /></label>
              </ActionForm></div>
            </Card>
            <Card title="Checklist">
              {j.checklist.length === 0 ? <Empty>No checklist for this job.</Empty> : open ? (
                <ActionForm action={saveChecklist} label="Save the checklist" tone="quiet" hidden={{ id: j.id }}>
                  <fieldset className="w-full"><legend className="sr-only">Checklist</legend>{j.checklist.map((c, i) => (
                    <label key={i} className="flex min-h-12 items-center gap-3 text-sm"><input type="checkbox" name="ticked" value={String(i)} defaultChecked={!!j.ticked?.[String(i)]} className="h-6 w-6" />{c}</label>))}</fieldset>
                </ActionForm>) : <ul className="space-y-1 text-sm">{j.checklist.map((c, i) => <li key={i}>{j.ticked?.[String(i)] ? 'Done: ' : 'Not ticked: '}{c}</li>)}</ul>}
            </Card>
            <Card title={`Photos (${photos.length})`}>
              {photos.length ? <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="sub-photos">{photos.map((p, i) => (
                <li key={p.id}><a href={subFile(p.key)} target="_blank" rel="noopener"><Image src={subFile(p.key)} alt={`${p.kind} photo ${i + 1}`} width={240} height={240} unoptimized className="aspect-square w-full rounded-md object-cover" /></a><span className="text-xs">{p.kind}</span></li>))}</ul> : <Empty>No photo yet. Take before photos when you arrive and after photos when you finish.</Empty>}
              {(['before', 'after'] as const).filter((k) => open || (['completed', 'invoiced', 'paid'].includes(j.status) && !photos.some((p) => p.kind === k))).map((k) => (
                <div key={k} className="mt-3"><ActionForm action={addJobPhoto} label={k === 'before' ? 'Add a before photo' : 'Add an after photo'} tone="quiet" hidden={{ id: j.id, kind: k }}>
                  <label className="text-sm font-semibold">{k === 'before' ? 'Before' : 'After'} photo<input name="photo" type="file" accept="image/jpeg,image/png" capture="environment" required className={input} /></label>
                </ActionForm></div>))}
            </Card>
            <Card title="Tell Dispatch about a problem">
              {(j.issues ?? []).length ? <ul className="mb-4 space-y-2 text-sm">{j.issues!.map((i) => <li key={i.id}><span className="font-semibold">{i.kind.replace(/_/g, ' ')}</span> · {when(i.created_at)} · <Pill value={i.status} /><br />{i.body}{i.answer ? <><br />Dispatch: {i.answer}</> : null}</li>)}</ul> : null}
              <ActionForm action={reportIssue} label="Send to Dispatch" tone="quiet" hidden={{ id: j.id }}>
                <label className="text-sm font-semibold">About<select name="kind" className={input}>{ISSUE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className="w-full text-sm font-semibold">What happened<textarea name="body" required minLength={5} maxLength={2000} rows={3} className={`${input} py-2`} /></label>
              </ActionForm>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
