import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ADMIN_COPY, jobChoices, JOB_WORKING } from '@/features/admin/copy';
import { deskInput, Fact } from '@/features/admin/desk-ui';
import { adminJob } from '@/features/admin/legacy';
import { plainWord } from '@/features/admin/words';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill, when } from '@/features/staff/ui';
import { slot } from '@/lib/clock';
import { dollars, longDay } from '@/lib/money';
import { saveDeskJob, sendDeskMessage } from '@/server/actions/admin-desk';
import { makeInvoice } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';

const C = ADMIN_COPY.job;
const cad = (n: number | null) => (n === null || n === undefined ? C.notSet : dollars(Math.round(Number(n) * 100)));

export default async function AdminJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireAdmin('/admin/jobs');
  // a new job starts as a quote, so the client signs and pays the deposit first
  if (id === 'new') redirect('/staff/quotes');
  const d = await adminJob(me, id);
  if (!d) notFound();
  const { job } = d;
  const a = job.service_address;
  const open = JOB_WORKING.includes(job.status);
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/jobs" className="inline-flex min-h-11 items-center text-teal-800 underline">{C.back}</Link></p>
      <PageTitle title={`${C.title} ${job.job_number ?? ''}`} sub={`${plainWord(job.service_type)} · ${job.customer_name ?? job.customer_email}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title={C.details} action={<Pill value={job.status} />}>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact label={C.customer}>{job.customer_name ? <>{job.customer_name}<br /></> : null}<a href={`mailto:${job.customer_email}`} className="font-normal underline">{job.customer_email}</a></Fact>
              <Fact label={C.address}>{[a?.line1, a?.unit, a?.city, a?.postal ?? a?.postal_code].filter(Boolean).join(', ') || C.notSet}</Fact>
              <Fact label={C.scheduled}>{job.scheduled_date ? `${longDay(job.scheduled_date)}${job.scheduled_time_start ? `, ${slot(job.scheduled_time_start, job.scheduled_time_end)}` : ''}` : job.preferred_date ? `${C.notSet} (the client asks for ${longDay(job.preferred_date)})` : C.notSet}</Fact>
              <Fact label={C.fleet}>{job.cleanguys_fleets?.name ?? C.unassigned}</Fact>
              <Fact label={C.quoted}>{cad(job.quoted_amount_cad)}</Fact>
              <Fact label={C.final}>{cad(job.final_amount_cad)}</Fact>
            </dl>
            {job.notes ? <div className="mt-4 text-sm"><p className="text-slate-700">{C.customerNotes}</p><p className="whitespace-pre-line">{job.notes}</p></div> : null}
            {job.cancel_reason ? <p className="mt-4 text-sm">Cancelled: {job.cancel_reason}</p> : null}
            <p className="mt-4"><Link href={`/staff/jobs/${job.id}`} className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold hover:border-teal-600">{C.staffPortal}</Link></p>
          </Card>
          <Card title={C.controls}>
            {open ? null : <p className="mb-4 rounded-md bg-slate-50 p-3 text-sm">{C.closed}</p>}
            <ActionForm action={saveDeskJob} label={C.save} hidden={{ id: job.id, ...(open ? {} : { status: job.status, fleet_id: job.fleet_id ?? '' }) }}>
              {open ? <>
                <label className="w-full text-sm font-semibold sm:w-56">{C.status}<select key={`s-${job.status}`} name="status" defaultValue={job.status} className={deskInput}>{jobChoices(job.status).map((s) => <option key={s} value={s}>{plainWord(s)}</option>)}</select></label>
                <label className="w-full text-sm font-semibold sm:w-56">{C.fleet}<select key={`f-${job.fleet_id}`} name="fleet_id" defaultValue={job.fleet_id ?? ''} className={deskInput}><option value="">{C.unassigned}</option>{d.fleets.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
              </> : null}
              <label className="w-full text-sm font-semibold">{C.internalNotes}<textarea key={`n-${job.internal_notes}`} name="internal_notes" rows={3} maxLength={4000} defaultValue={job.internal_notes ?? ''} className={`${deskInput} py-2`} /></label>
            </ActionForm>
            {d.open_invoice ? <p className="mt-4 text-sm">{C.openInvoice}: <span className="font-semibold">{d.open_invoice}</span></p>
              : job.status === 'completed' ? <div className="mt-4 border-t border-slate-200 pt-4"><ActionForm action={makeInvoice} label={C.createInvoice} tone="quiet" hidden={{ job_id: job.id }} /></div> : null}
          </Card>
          <Card title={C.photos}>
            {d.photos.length ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{d.photos.map((p) => (
                <li key={p.id}>
                  {p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="relative block aspect-square overflow-hidden rounded-lg bg-slate-100"><Image src={p.url} alt={`${plainWord(p.photo_type)} photo, ${when(p.uploaded_at)}`} fill unoptimized className="object-cover" /></a> : <p className="flex aspect-square items-center justify-center rounded-lg bg-slate-100 p-2 text-center text-sm text-slate-700">This photo cannot be opened now.</p>}
                  <p className="mt-1 text-sm">{plainWord(p.photo_type)}</p>
                </li>))}</ul>
            ) : <Empty>{C.photosEmpty}</Empty>}
          </Card>
          {d.items.length ? (
            <Card title={C.items}>
              <ul className="divide-y divide-slate-100 text-sm">{d.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-4 py-2"><span className="min-w-0 break-words">{i.description}{Number(i.quantity) !== 1 ? <span className="text-slate-700"> · {Number(i.quantity)} at {cad(i.unit_price_cad)}</span> : null}</span><span className="font-semibold">{cad(i.total_cad)}</span></li>))}</ul>
            </Card>) : null}
        </div>
        <div className="min-w-0 space-y-6">
          <Card title={C.messages}>
            {d.messages.length ? (
              <ul tabIndex={0} aria-label="Messages" className="mb-4 max-h-96 space-y-2 overflow-y-auto" data-testid="desk-messages">{d.messages.map((m) => (
                <li key={m.id} className={`rounded-lg p-3 text-sm ${m.sender_type === 'admin' ? 'bg-teal-50' : 'bg-slate-50'}`}>
                  <p className="text-xs text-slate-700">{m.sender_type === 'admin' ? 'CleanGuys' : plainWord(m.sender_type === 'fleet' ? 'crew' : m.sender_type)} · {when(m.created_at)}</p>
                  <p className="whitespace-pre-line break-words">{m.message}</p>
                </li>))}</ul>
            ) : <div className="mb-4"><Empty>{C.messagesEmpty}</Empty></div>}
            <ActionForm action={sendDeskMessage} label={C.send} hidden={{ id: job.id }}>
              <label className="w-full text-sm font-semibold">{C.messagePlaceholder}<textarea name="message" rows={2} required maxLength={2000} className={`${deskInput} py-2`} /></label>
            </ActionForm>
          </Card>
          <Card title={C.time}>
            {d.timeEntries.length ? <ul className="space-y-2 text-sm">{d.timeEntries.map((t) => <li key={t.id}>{C.timeIn} {t.clock_in ? when(t.clock_in) : C.notSet}<br />{t.clock_out ? `${C.timeOut} ${when(t.clock_out)}${t.duration_mins ? ` · ${t.duration_mins} min` : ''}` : C.stillIn}</li>)}</ul> : <Empty>{C.timeEmpty}</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}
