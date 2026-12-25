import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { deskInput, Fact } from '@/features/admin/desk-ui';
import { plainWord } from '@/features/admin/words';
import { FLEET_COPY, FLEET_STATUS_FLOW } from '@/features/site-pages/fleet';
import { payWords, StatusPill, type CrewJobRow } from '@/features/site-pages/FleetJobRow';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { ClockForm } from '@/features/subs/ClockForm';
import { hhmm } from '@/lib/clock';
import { longDay } from '@/lib/money';
import { crewMessage, crewPhoto, crewStep } from '@/server/actions/crew';
import { crewCall, withSignedUrls } from '@/server/legacy-portal';

interface CrewJob extends CrewJobRow {
  notes: string | null; access_notes?: string | null; address: { line1?: string | null; unit?: string | null; city?: string | null; province?: string | null; postal_code?: string | null };
  photos: Array<{ id: string; photo_type: string; uploaded_at: string; key: string | null; url: string | null }>;
  messages: Array<{ id: string; sender_type: string; message: string; created_at: string }>;
  time_entries: Array<{ id: string; clock_in: string | null; clock_out: string | null; duration_mins: number | null }>;
}

export default async function FleetJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound();
  const j = await crewCall<CrewJob | null>('job', { id });
  if (!j) notFound();
  const photos = await withSignedUrls(j.photos.map((p) => ({ ...p, storage_key: p.key })));
  const next = FLEET_STATUS_FLOW[j.status] ?? null;
  const has = (k: string) => j.photos.some((p) => p.photo_type === k);
  const blocked = j.status === 'en_route' && !has('before') ? FLEET_COPY.beforeFirst : j.status === 'in_progress' && !has('after') ? FLEET_COPY.afterFirst : null;
  const a = j.address;
  const where = [a.line1, a.unit ? `unit ${a.unit}` : null, a.city, a.province, a.postal_code].filter(Boolean).join(', ');
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/fleet/jobs" className="inline-flex min-h-11 items-center text-teal-800 underline">All jobs</Link></p>
      <PageTitle title={plainWord(j.service_type)} sub={`Job ${j.job_number ?? ''}`} />
      <div className="space-y-6">
        <Card title="The job" action={<StatusPill status={j.status} />}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label="Date">{j.scheduled_date ? `${longDay(j.scheduled_date)}${j.time_start ? `, from ${hhmm(j.time_start)}` : ''}` : 'Not set yet'}</Fact>
            <Fact label="Your payout">{payWords(j.fleet_payout_cad)}</Fact>
            <Fact label="Address">{where || 'To be confirmed'}{where ? <><br /><a href={`https://maps.google.com/?q=${encodeURIComponent([a.line1, a.city].filter(Boolean).join(', '))}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-normal text-teal-800 underline">Open the map</a></> : null}</Fact>
            {j.notes ? <Fact label="Notes"><span className="whitespace-pre-line font-normal">{j.notes}</span></Fact> : null}
          </dl>
          {j.access_notes ? <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="access-notes"><p className="font-semibold">Getting in</p><p className="whitespace-pre-wrap">{j.access_notes}</p><p className="mt-1 text-slate-700">For your crew only. It goes away when the job is done.</p></div> : null}
          {next ? (
            <div className="mt-5 border-t border-slate-200 pt-5" data-testid="crew-step">
              {blocked ? <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{blocked}</p> : <ClockForm key={j.status} action={crewStep} id={`${j.id}:${next.next}`} mode="in" label={next.label} />}
            </div>) : null}
        </Card>
        <Card title="Photos">
          <div className="grid gap-6 sm:grid-cols-2">{(['before', 'after'] as const).map((kind) => {
            const list = photos.filter((p) => p.photo_type === kind);
            return (
              <div key={kind}>
                <h3 className="mb-2 text-sm font-bold">{plainWord(kind)} the work ({list.length})</h3>
                {list.length ? <ul className="mb-3 grid grid-cols-3 gap-2">{list.map((p) => <li key={p.id} className="relative aspect-square overflow-hidden rounded-lg bg-slate-100"><Image src={p.url} alt={`${plainWord(kind)} the work, ${when(p.uploaded_at)}`} fill unoptimized className="object-cover" /></li>)}</ul> : null}
                <ActionForm action={crewPhoto} label={`Add the ${kind} photo`} tone="quiet" hidden={{ id: j.id, kind }}>
                  <label className="w-full text-sm font-semibold">Photo {kind} the work<input type="file" name="photo" accept="image/jpeg,image/png" required className="mt-1 block min-h-11 w-full text-sm font-normal" /></label>
                </ActionForm>
              </div>);
          })}</div>
        </Card>
        {j.time_entries.length ? (
          <Card title="Your hours"><ul className="space-y-1 text-sm">{j.time_entries.map((t) => <li key={t.id}>Started {t.clock_in ? when(t.clock_in) : 'not set'} · {t.clock_out ? `done ${when(t.clock_out)}${t.duration_mins !== null ? ` · ${t.duration_mins} min` : ''}` : 'still working'}</li>)}</ul></Card>) : null}
        <Card title="Messages">
          {j.messages.length ? (
            <ul tabIndex={0} aria-label="Messages" className="mb-4 max-h-96 space-y-2 overflow-y-auto" data-testid="crew-messages">{j.messages.map((m) => (
              <li key={m.id} className={`rounded-lg p-3 text-sm ${m.sender_type === 'fleet' ? 'bg-teal-50' : 'bg-slate-50'}`}><p className="text-xs text-slate-700">{m.sender_type === 'fleet' ? 'You' : m.sender_type === 'customer' ? 'The client' : 'CleanGuys'} · {when(m.created_at)}</p><p className="whitespace-pre-line break-words">{m.message}</p></li>))}</ul>
          ) : <div className="mb-4"><Empty>{FLEET_COPY.noMessages}</Empty></div>}
          <ActionForm action={crewMessage} label="Send" hidden={{ id: j.id }}>
            <label className="w-full text-sm font-semibold">{FLEET_COPY.messagePlaceholder}<textarea name="message" rows={2} required maxLength={2000} className={`${deskInput} py-2`} /></label>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
