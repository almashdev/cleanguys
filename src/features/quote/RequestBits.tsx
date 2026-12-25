import { detailLines, rangeText, type Details, type Estimate } from '@/lib/quote-options';

// What a client told us beside the contact details, as staff read it on a lead and on its quote: the services, the answers about the
// property, the range the client saw, the photos, and that there are access notes (what they say is for the crew only).
export interface RequestInfo { services: string[]; details: Details; estimate: Estimate | null; photos: string[]; has_access_notes: boolean }
export function RequestBits({ r, services = true }: { r: RequestInfo; services?: boolean }) {
  const d = detailLines(r.details);
  return (
    <div className="space-y-4 text-sm" data-testid="request-bits">
      <dl className="grid gap-3 sm:grid-cols-2">
        {services ? <div><dt className="text-slate-700">{r.services.length > 1 ? 'Services' : 'Service'}</dt><dd className="font-semibold">{r.services.length > 1 ? <ul>{r.services.map((s) => <li key={s}>{s}</li>)}</ul> : r.services[0]}</dd></div> : null}
        {d.map((x) => <div key={x.key}><dt className="text-slate-700">{x.label}</dt><dd className="font-semibold">{x.value}</dd></div>)}
        {r.estimate?.lines.length ? <div><dt className="text-slate-700">Range the client saw</dt><dd className="font-semibold">{rangeText(r.estimate.low_cents, r.estimate.high_cents)} before HST{r.estimate.later.length ? <span className="block font-normal text-slate-700">Without {r.estimate.later.join(', ')}</span> : null}</dd></div> : null}
        {r.has_access_notes ? <div><dt className="text-slate-700">Access notes</dt><dd className="font-semibold">Saved. Only the crew with the job sees them.</dd></div> : null}
      </dl>
      {r.photos.length ? (
        <ul className="flex flex-wrap gap-2" aria-label="Photos from the client">
          {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind the staff sign-in */}
          {r.photos.map((k, i) => <li key={k}><a href={`/staff/files/${k}`} target="_blank" rel="noopener noreferrer"><img src={`/staff/files/${k}`} alt={`Client photo ${i + 1}`} loading="lazy" className="h-24 w-24 rounded-lg border border-slate-200 object-cover" /></a></li>)}
        </ul>
      ) : null}
    </div>
  );
}
