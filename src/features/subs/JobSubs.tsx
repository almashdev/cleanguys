import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, Pill, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { dollars } from '@/lib/money';
import { answerIssue, flagSub, offerJob, rateJob, withdrawJob } from '@/server/actions/subs-staff';
import type { Staff } from '@/server/session';
import { FLAG_KINDS, staffFile } from './labels';

interface Subs {
  default_payout_cents: number; net_cents: number; margin_pct: number; payout_cents: number | null;
  matching: Array<{ id: string; name: string; payout_cents: number; rating: number | null; review_count: number | null; open_flags: number }>;
  offers: Array<{ id: string; company: string; mode: string; status: string; payout_cents: number; expires_at: string; reason: string | null; created_at: string }>;
  issues: Array<{ id: string; company: string; kind: string; body: string; status: string; answer: string | null; created_at: string }>;
  photos: Array<{ kind: string; key: string }>; rating: { stars: number; note: string | null } | null; client_rating: { stars: number; note: string | null } | null;
  payout: { payout_cents: number; status: string; kept_cents: number } | null; checklist: string[]; ticked: Record<string, boolean>;
}
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';

/** The subcontractor side of a job for Dispatch: offer it (first come or to one company), see the answers, take it
 *  back, answer the company's problems, check the photos and checklist, rate the work. */
export async function JobSubs({ me, job }: { me: Staff; job: { id: string; status: string; fleet_id: string | null; crew: string | null; site: boolean } }) {
  const s = await door<Subs>(me, 'staff_read', 'job_subs', { id: job.id });
  const dispatch = me.role === 'admin' || me.role === 'dispatch';
  const offerable = !job.site && !job.fleet_id && ['quote_accepted', 'requested', 'scheduled', 'assigned'].includes(job.status);
  const done = ['completed', 'invoiced', 'paid'].includes(job.status);
  return (
    <Card title="Subcontractor" action={job.crew ? <span className="text-sm font-semibold">{job.crew}</span> : undefined}>
      {job.site ? <p className="mb-3 text-sm text-slate-700">Booked on the company's own partner site: the job is theirs. CleanGuys keeps the platform fee from the payout.</p> : null}
      {offerable && dispatch ? (
        <div className="space-y-4">
          <p className="text-sm text-slate-700">Price before tax {dollars(s.net_cents)}. Standard payout {dollars(s.default_payout_cents)} (CleanGuys keeps {s.margin_pct} percent). {s.matching.length} active compan{s.matching.length === 1 ? 'y does' : 'ies do'} this service in this area.</p>
          <ActionForm action={offerJob} label="Offer to every matching company" hidden={{ job_id: job.id, mode: 'first_come' }}>
            <label className="text-sm font-semibold">Payout ($, empty for its own pay terms)<input name="payout" inputMode="decimal" className={`${input} w-32`} /></label>
          </ActionForm>
          <ActionForm action={offerJob} label="Offer to this company only" tone="quiet" hidden={{ job_id: job.id, mode: 'assigned' }}>
            <label className="text-sm font-semibold">Company<select name="fleet_id" className={input}><option value="">Choose a company</option>{s.matching.map((m) => <option key={m.id} value={m.id}>{m.name}, {dollars(m.payout_cents)}{m.rating ? `, ${Number(m.rating).toFixed(1)} of 5` : ''}{m.open_flags ? `, ${m.open_flags} flags` : ''}</option>)}</select></label>
            <label className="text-sm font-semibold">Payout ($)<input name="payout" inputMode="decimal" className={`${input} w-32`} /></label>
          </ActionForm>
        </div>) : null}
      {offerable && me.role !== 'sales' ? <p className="mt-4 text-sm"><Link className="inline-flex min-h-11 items-center underline" href={`/staff/supplier-prices?job=${job.id}`}>Compare what companies ask for this job</Link></p> : null}
      {s.offers.length ? (
        <><h3 className="mt-4 text-sm font-bold">Offers</h3>
          <ul className="mt-1 space-y-1 text-sm" data-testid="job-offers">{s.offers.map((o) => <li key={o.id}>{o.company} · {o.mode === 'assigned' ? 'assigned' : 'first come'} · {dollars(o.payout_cents)} · <Pill value={o.status} />{o.status === 'open' ? ` · until ${when(o.expires_at)}` : ''}{o.reason ? ` · ${o.reason}` : ''}</li>)}</ul></>) : null}
      {dispatch && !job.site && (s.offers.some((o) => o.status === 'open') || (job.fleet_id && ['scheduled', 'assigned'].includes(job.status))) ? (
        <div className="mt-4"><ActionForm action={withdrawJob} label={job.fleet_id ? 'Take the job back' : 'Close the open offers'} tone="quiet" hidden={{ job_id: job.id }}>
          {job.fleet_id ? <label className="text-sm font-semibold">Reason the company reads<input name="reason" maxLength={300} className={`${input} w-64 max-w-full`} /></label> : null}
        </ActionForm></div>) : null}
      {s.issues.length ? (
        <><h3 className="mt-4 text-sm font-bold">Problems reported</h3>
          <ul className="mt-1 space-y-3 text-sm">{s.issues.map((i) => (
            <li key={i.id}><p>{i.company} · {i.kind.replace(/_/g, ' ')} · {when(i.created_at)} · <Pill value={i.status} /></p><p className="text-slate-700">{i.body}</p>{i.answer ? <p className="text-slate-700">Answer: {i.answer}</p> : null}
              {i.status === 'open' && dispatch ? <div className="mt-2"><ActionForm action={answerIssue} label="Send the answer" hidden={{ id: i.id, job_id: job.id }}><label className="text-sm font-semibold">Answer<input name="answer" maxLength={1000} className={`${input} w-72 max-w-full`} /></label></ActionForm></div> : null}
            </li>))}</ul></>) : null}
      {job.fleet_id ? (
        <><h3 className="mt-4 text-sm font-bold">Checklist</h3>
          {s.checklist.length ? <ul className="mt-1 space-y-1 text-sm">{s.checklist.map((c, i) => <li key={i}>{s.ticked[String(i)] ? 'Done: ' : 'Not yet: '}{c}</li>)}</ul> : <Empty>No checklist.</Empty>}
          <h3 className="mt-4 text-sm font-bold">Photos</h3>
          {s.photos.length ? <ul className="mt-1 flex flex-wrap gap-3 text-sm">{s.photos.map((p, i) => <li key={i}><a className="underline" href={staffFile(p.key)} target="_blank" rel="noopener">{p.kind} photo {i + 1}</a></li>)}</ul> : <Empty>No photo yet.</Empty>}</>) : null}
      {s.payout ? <p className="mt-4 text-sm">Payout {dollars(s.payout.payout_cents)}, CleanGuys keeps {dollars(s.payout.kept_cents)} · <Pill value={s.payout.status} /></p> : null}
      {done && job.fleet_id ? (
        <div className="mt-4 space-y-4">
          {s.client_rating ? <p className="text-sm">The client rated it {s.client_rating.stars} of 5{s.client_rating.note ? `: ${s.client_rating.note}` : ''}.</p> : null}
          {dispatch ? <ActionForm action={rateJob} label={s.rating ? 'Change the rating' : 'Rate the work'} tone="quiet" hidden={{ job_id: job.id }}>
            <label className="text-sm font-semibold">Stars<select name="stars" defaultValue={String(s.rating?.stars ?? 5)} className={input}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
            <label className="text-sm font-semibold">Note<input name="note" defaultValue={s.rating?.note ?? ''} maxLength={1000} className={`${input} w-64 max-w-full`} /></label>
          </ActionForm> : null}
        </div>) : null}
      {job.fleet_id && dispatch ? (
        <div className="mt-4"><ActionForm action={flagSub} label="Record a quality flag" tone="quiet" hidden={{ job_id: job.id }}>
          <label className="text-sm font-semibold">About<select name="kind" className={input}>{FLAG_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="text-sm font-semibold">How serious<select name="severity" className={input}><option value="minor">Minor</option><option value="major">Major</option></select></label>
          <label className="text-sm font-semibold">What happened<input name="note" maxLength={1000} className={`${input} w-64 max-w-full`} /></label>
        </ActionForm></div>) : null}
    </Card>
  );
}
