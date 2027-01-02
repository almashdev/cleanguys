import { stop } from '@almash/kit/time';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { PrintButton } from '@/features/checks/PrintButton';
import { door, Refusal } from '@/lib/db';
import { dollars } from '@/lib/money';
import { setDispute } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { Phone } from '@/features/staff/Phone';

interface Charge { id: string; label: string; amount_cents: number; tax_cents: number; evidence_status: string; note: string | null; override_reason: string | null; evidence: { photos: number; items: Array<{ kind: string; key: string | null; note: string | null; at: string }> } | null }
interface Pack {
  case: { id: string; number: string; variant: string; reason: string; amount_cents: number | null; due_at: string | null; status: string; notes: string | null; processor_id: string | null };
  letter: string; business: { name: string; legal_name: string; address: string; phone: string; email: string };
  job: { id: string; job_number: string; status: string; service: string; address: { line1?: string; city?: string; postal?: string } | null; date: string | null; start: string | null; end: string | null; crew: string | null; done_at: string | null; done_written_at?: string | null };
  client: { name: string | null; email: string; phone: string | null } | null; request: { number: string; created_at: string; source: string | null; landing: string | null } | null;
  quote: { number: string; total_cents: number; signed_at: string | null; deposit_cents: number; deposit_paid_at: string | null } | null;
  signatures: Array<{ signed_at: string; name: string | null; method: string; ip: string | null; device: string | null; content_sha256: string; subject: string }>;
  lines: Array<{ label: string; quantity: number; total_cents: number }>;
  money: { total_cents: number; paid_cents: number; balance_cents: number; charges: Charge[]; payments: Array<{ id: string; reference: string; method: string; kind: string; status: string; amount_cents: number; card: string | null; created_at: string }>; invoices: Array<{ id: string; number: string; amount_cents: number; status: string }> };
  photos: Array<{ id: string; kind: string; at: string }>; clock: Array<{ in: string; out: string | null; minutes: number | null; place_in: unknown; place_out: unknown }>;
  notes: Array<{ body: string; at: string; crew: boolean }>; claims: Array<{ id: string; number: string; description: string; liable: string; status: string; resolution: string | null; photos: number }>;
  changes: Array<{ kind: string; note: string | null; status: string; at: string }>; notices: Array<{ template: string; subject: string; status: string; sent_at: string | null; provider: string | null; message_id: string | null; created_at: string }>;
  texts: Array<{ template: string; status: string; sent_at: string | null; outcome: string | null }>; history: { jobs: number; paid: number };
}
const H = ({ children }: { children: React.ReactNode }) => <h3 className="mt-5 text-sm font-bold">{children}</h3>;

// One dispute: its cover letter and the evidence pack, laid out to print or save as a PDF from the browser.
export default async function DisputePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/disputes');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let p: Pack | null = null;
  try { p = await door<Pack | null>(me, 'staff_read', 'dispute_pack', { id }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  if (!p) notFound();
  const c = p.case; const j = p.job;
  return (
    <>
      <p className="crumbs mb-2 text-sm print:hidden"><Link href="/staff/disputes" className="text-teal-800 underline">Disputes</Link> / {c.number}</p>
      <PageTitle title={`Dispute ${c.number}`} sub={`Job ${j.job_number} · ${c.reason.replace(/_/g, ' ')}${c.amount_cents ? ` · ${dollars(c.amount_cents)}` : ''}${c.due_at ? ` · due ${when(c.due_at)}` : ''}`} />
      <div className="mb-6 flex flex-wrap items-end gap-4 print:hidden">
        <PrintButton label="Print the pack or save it as a PDF" /><Pill value={c.status} />
        {c.status === 'open' ? <ActionForm action={setDispute} label="Mark as sent" hidden={{ id: c.id, status: 'submitted' }} /> : null}
        {c.status === 'submitted' ? <><ActionForm action={setDispute} label="We won" tone="quiet" hidden={{ id: c.id, status: 'won' }} /><ActionForm action={setDispute} label="We lost" tone="quiet" hidden={{ id: c.id, status: 'lost' }} /></> : null}
        <Link className="inline-flex min-h-11 items-center text-teal-800 underline" href={`/staff/jobs/${j.id}`}>Open job {j.job_number}</Link>
      </div>
      <div className="space-y-6" data-testid="dispute-pack">
        <Card title="Cover letter">
          <p className="text-sm">{p.business.legal_name || p.business.name}{p.business.address ? `, ${p.business.address}` : ''}</p>
          <p className="mt-3 text-sm">Re: {c.processor_id ? `dispute ${c.processor_id}, ` : ''}job {j.job_number}{c.amount_cents ? `, ${dollars(c.amount_cents)}` : ''}</p>
          <p className="mt-3 text-sm">{p.letter}</p>
          {c.notes ? <p className="mt-3 whitespace-pre-wrap text-sm">{c.notes}</p> : null}
          <div className="mt-4 print:hidden"><ActionForm action={setDispute} label="Save notes" tone="quiet" hidden={{ id: c.id }}><label className="w-full text-sm font-semibold">Notes added to the letter<textarea name="notes" defaultValue={c.notes ?? ''} rows={3} maxLength={4000} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label></ActionForm></div>
        </Card>
        <Card title="1. The client and the agreement">
          <div className="text-sm">{p.client?.name ?? 'Client'} · {p.client?.email} · <Phone value={p.client?.phone} kind="job" id={p.job.id} none="no phone" /></div>
          {p.request ? <p className="text-sm">Quote request {p.request.number}, sent {when(p.request.created_at)}{p.request.source ? ` (came from ${p.request.source})` : ''}.</p> : null}
          {p.quote ? <p className="text-sm">Quote {p.quote.number} for {dollars(p.quote.total_cents)}{p.quote.signed_at ? `, signed ${when(p.quote.signed_at)}` : ', not signed'}{p.quote.deposit_paid_at ? `; deposit ${dollars(p.quote.deposit_cents)} paid ${stop(when(p.quote.deposit_paid_at))}` : '.'}</p> : <Empty>No quote on this job.</Empty>}
          <H>Signing proof</H>
          {p.signatures.length ? <ul className="mt-1 space-y-1 text-sm">{p.signatures.map((s, i) => <li key={i} className="[overflow-wrap:anywhere]">{when(s.signed_at)} · {s.name ?? 'signed'} ({s.method}) · network address {s.ip ?? 'not kept'} · {s.device ?? 'device not kept'} · document fingerprint {s.content_sha256.slice(0, 16)}</li>)}</ul> : <Empty>No signature on file.</Empty>}
          <H>What was agreed</H>
          <ul className="mt-1 space-y-1 text-sm">{p.lines.map((l, i) => <li key={i}>{l.label} · {l.quantity} · {dollars(l.total_cents)}</li>)}</ul>
          <p className="mt-2 text-sm">Earlier jobs for this client: {p.history.jobs}, paid in full: {p.history.paid}.</p>
        </Card>
        <Card title="2. The work">
          <p className="text-sm">{j.service} at {[j.address?.line1, j.address?.city, j.address?.postal].filter(Boolean).join(', ') || 'no address'} on {j.date ?? 'no date'}{j.crew ? `, by ${j.crew}` : ''}{j.done_at ? `; done ${j.done_written_at ? `${when(j.done_at)}, written down by staff ${stop(when(j.done_written_at))}` : stop(when(j.done_at))}` : '.'} Status: {j.status.replace(/_/g, ' ')}.</p>
          <H>Clock record</H>
          {p.clock.length ? <ul className="mt-1 space-y-1 text-sm">{p.clock.map((t, i) => <li key={i}>In {when(t.in)}{t.place_in ? ' (at the place)' : ''} · out {t.out ? when(t.out) : 'open'}{t.place_out ? ' (at the place)' : ''}{t.minutes ? ` · ${t.minutes} minutes` : ''}</li>)}</ul> : <Empty>No clock record.</Empty>}
          <H>Photos ({p.photos.length})</H>
          {p.photos.length ? <ul className="mt-1 space-y-1 text-sm">{p.photos.map((x) => <li key={x.id}>{x.kind} photo, {when(x.at)}</li>)}</ul> : <Empty>No photo on this job.</Empty>}
          <p className="mt-1 text-sm print:hidden">The photos themselves are on the job page: print them from there with the pack.</p>
          {p.notes.length ? <><H>Notes</H><ul className="mt-1 space-y-1 text-sm">{p.notes.map((n, i) => <li key={i}>{when(n.at)} · {n.crew ? 'crew' : 'staff'}: {n.body}</li>)}</ul></> : null}
          {p.changes.length ? <><H>Changes asked</H><ul className="mt-1 space-y-1 text-sm">{p.changes.map((n, i) => <li key={i}>{when(n.at)} · {n.kind.replace(/_/g, ' ')} · {n.status}{n.note ? `: ${n.note}` : ''}</li>)}</ul></> : null}
        </Card>
        <Card title="3. The money">
          <p className="text-sm">Total {dollars(p.money.total_cents)} · paid {dollars(p.money.paid_cents)} · left {dollars(p.money.balance_cents)}</p>
          <H>Payments</H>
          {p.money.payments.length ? <ul className="mt-1 space-y-1 text-sm">{p.money.payments.map((y) => <li key={y.id}>{when(y.created_at)} · {dollars(y.amount_cents)} · {y.kind === 'manual' ? y.method : y.card ?? 'card'} · {y.status} · {y.reference}</li>)}</ul> : <Empty>No payment.</Empty>}
          <H>Charges and their evidence</H>
          {p.money.charges.length ? <ul className="mt-1 space-y-2 text-sm">{p.money.charges.map((x) => (
            <li key={x.id}>{x.label} · {dollars(x.amount_cents + x.tax_cents)} · evidence: {x.evidence_status.replace(/_/g, ' ')}{x.override_reason ? ` (Admin override: ${x.override_reason})` : ''}{x.note ? ` · ${x.note}` : ''}
              {x.evidence?.items.length ? <ul className="ml-4 list-disc">{x.evidence.items.map((e, i) => <li key={i}>{when(e.at)} · {e.kind === 'note' ? e.note : 'photo'}</li>)}</ul> : null}</li>))}</ul> : <Empty>No extra charge.</Empty>}
          {p.claims.length ? <><H>Damage claims</H><ul className="mt-1 space-y-1 text-sm">{p.claims.map((d) => <li key={d.id}>{d.number} · {d.status} · liable: {d.liable} · {d.photos} photos · {d.description}{d.resolution ? ` Outcome: ${d.resolution}` : ''}</li>)}</ul></> : null}
        </Card>
        <Card title="4. What the client was told">
          {p.notices.length ? <ul className="mt-1 space-y-1 text-sm">{p.notices.map((n, i) => <li key={i} className="[overflow-wrap:anywhere]">{when(n.created_at)} · {n.subject || n.template.replace(/_/g, ' ')} · {n.status}{n.sent_at ? ` ${when(n.sent_at)}` : ''}{n.message_id ? ` · ${n.provider} id ${n.message_id}` : ''}</li>)}</ul> : <Empty>No email on record for this job.</Empty>}
          {p.texts.length ? <><H>Texts</H><ul className="mt-1 space-y-1 text-sm">{p.texts.map((t, i) => <li key={i}>{t.template.replace(/_/g, ' ')} · {t.status}{t.sent_at ? ` ${when(t.sent_at)}` : ''}{t.outcome ? ` · ${t.outcome}` : ''}</li>)}</ul></> : null}
        </Card>
      </div>
    </>
  );
}
