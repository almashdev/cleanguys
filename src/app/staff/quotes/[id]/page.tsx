import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Refused, Pill, when } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { dollars, longDay } from '@/lib/money';
import { bookQuoteNow, reopenQuote, saveQuote, sendQuote, withdrawQuote } from '@/server/actions/staff';
import { TellClient } from '@/features/staff/TellClient';
import { requireStaff } from '@/server/session';
import { RequestBits, type RequestInfo } from '@/features/quote/RequestBits';
import { staffTierLine, type RewardStatus } from '@/features/client/rewards';
import { Phone } from '@/features/staff/Phone';

interface Line { label: string; kind: string; quantity: number; unit_cents: number; total_cents: number; service_slug: string | null }
interface Quote {
  rewards: RewardStatus | null;
  id: string; number: string; status: string; token: string; name: string | null; email: string; phone: string | null; service: string; address: { line1?: string; city?: string; postal?: string } | null;
  preferred_date: string | null; chosen_date: string | null; subtotal_cents: number; rush: boolean; rush_cents: number; discount_code: string | null; discount_cents: number; discount_label: string | null; override_cents: number | null;
  tax_cents: number; total_cents: number; deposit_cents: number; note: string | null; sent_at: string | null; expires_at: string | null; signed_at: string | null; deposit_paid_at: string | null;
  decline_reason: string | null; job_id: string | null; job_number: string | null; booked_by: string | null; book_reason: string | null; lead_id: string | null; sign_status: string | null;
  request: (RequestInfo & { property_type: string; notes: string | null }) | null;
  emailed: boolean;
  lines: Line[]; services: Array<{ slug: string; name: string; from_cents: number | null }>; history: Array<{ summary: string; at: string }>;
}
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2';
const cents = (c: number) => (c / 100).toFixed(2);

// The quote builder: lines (services and add-ons), rush, a code, a hand-set price and a note for the client. The
// totals and the deposit are worked out by the database on every save; a sent quote that changes goes out again at once.
export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff('/staff/quotes');
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  let q: Quote | null = null;
  try { q = await door<Quote | null>(me, 'staff_read', 'quote', { id }); } catch (e) { if (e instanceof Refusal) return <Refused why={e.message} />; throw e; }
  if (!q) notFound();
  const editable = q.status === 'pending' || q.status === 'sent';
  const rows = [...q.lines, ...Array.from({ length: 3 }, () => null)];
  return (
    <>
      <p className="crumbs mb-2 text-sm"><Link href="/staff/quotes" className="text-teal-800 underline">Quotes</Link>{q.lead_id ? <> / <Link href={`/staff/leads/${q.lead_id}`} className="text-teal-800 underline">Lead</Link></> : null} / {q.number}</p>
      <PageTitle title={`Quote ${q.number}`} sub={`${q.name ?? 'No name'} · ${q.service} · ${[q.address?.line1, q.address?.city].filter(Boolean).join(', ') || 'No address'}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Card title="Lines" action={<Pill value={q.status === 'pending' ? 'draft' : q.status} />}>
            {editable ? (
              <ActionForm action={saveQuote} guide="quote-save" label={q.status === 'sent' ? 'Save and update the client\'s quote' : 'Save the quote'} hidden={{ id: q.id }}>
                <div className="w-full min-w-0 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Lines of the quote">
                  <table className="rows-on-phone quote-lines w-full text-sm md:min-w-[560px]"><thead><tr className="text-left text-slate-700"><th className="py-1">Work</th><th>Type</th><th>Qty</th><th>Price each ($)</th></tr></thead>
                    <tbody>{rows.map((l, i) => (
                      <tr key={i}>
                        <td data-th="Work" className="pr-2"><input aria-label={`Line ${i + 1} work`} name={`label_${i}`} defaultValue={l?.label ?? ''} maxLength={120} className={`${input} w-full`} list="services" /><input type="hidden" name={`service_${i}`} value={l?.service_slug ?? ''} /></td>
                        <td data-th="Type" className="pr-2"><select aria-label={`Line ${i + 1} type`} name={`kind_${i}`} defaultValue={l?.kind ?? 'service'} className={input}><option value="service">Service</option><option value="addon">Add-on</option></select></td>
                        <td data-th="Qty" className="pr-2"><input aria-label={`Line ${i + 1} quantity`} name={`quantity_${i}`} defaultValue={l ? String(Number(l.quantity)) : ''} inputMode="decimal" className={`${input} w-20`} /></td>
                        <td data-th="Price each ($)"><input aria-label={`Line ${i + 1} price each`} name={`unit_${i}`} defaultValue={l ? cents(l.unit_cents) : ''} inputMode="decimal" className={`${input} w-28`} /></td>
                      </tr>))}</tbody></table>
                  <datalist id="services">{q.services.map((s) => <option key={s.slug} value={s.name} />)}</datalist>
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="rush" defaultChecked={q.rush} role="switch" className="switch" />Rush (surcharge before tax)</label>
                <label className="text-sm font-semibold">Promo or prize code<input name="code" defaultValue={q.discount_code ?? ''} maxLength={20} className={`${input} w-40 uppercase`} /></label>
                <label className="text-sm font-semibold">Hand-set price before tax ($, optional)<input name="total" defaultValue={q.override_cents ? cents(q.override_cents) : ''} inputMode="decimal" className={`${input} w-40`} /></label>
                <label className="w-full text-sm font-semibold">Note for the client (optional)<textarea name="note" rows={2} maxLength={1000} defaultValue={q.note ?? ''} className="mt-1 block w-full rounded-md border border-slate-300 p-2" /></label>
                {q.status === 'sent' ? <TellClient /> : null}
              </ActionForm>
            ) : (
              <ul className="space-y-1 text-sm">{q.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}{Number(l.quantity) !== 1 ? ` x ${Number(l.quantity)}` : ''}</span><span>{dollars(l.total_cents)}</span></li>)}</ul>
            )}
          </Card>
          {q.request ? <Card title="What the client asked for"><RequestBits r={q.request} />{q.request.notes ? <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{q.request.notes}</p> : null}</Card> : null}
          <Card title="Totals">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-700">Lines</dt><dd className="font-semibold">{dollars(q.subtotal_cents)}</dd></div>
              {q.rush_cents ? <div><dt className="text-slate-700">Rush</dt><dd className="font-semibold">{dollars(q.rush_cents)}</dd></div> : null}
              {q.discount_cents ? <div><dt className="text-slate-700">{q.discount_label}</dt><dd className="font-semibold">minus {dollars(q.discount_cents)}</dd></div> : null}
              {q.override_cents ? <div><dt className="text-slate-700">Hand-set price</dt><dd className="font-semibold">{dollars(q.override_cents)}</dd></div> : null}
              <div><dt className="text-slate-700">HST</dt><dd className="font-semibold">{dollars(q.tax_cents)}</dd></div>
              <div><dt className="text-slate-700">Total</dt><dd className="text-lg font-bold" data-testid="staff-quote-total">{dollars(q.total_cents)}</dd></div>
              <div><dt className="text-slate-700">Deposit to book</dt><dd className="font-semibold">{q.deposit_cents ? dollars(q.deposit_cents) : 'None (under the deposit amount)'}</dd></div>
            </dl>
          </Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card title="Send and book">
            <div className="space-y-4">
              {q.status === 'pending' ? <ActionForm action={sendQuote} guide="quote-send" label={q.sent_at ? 'Send the changed quote' : 'Send to the client'} hidden={{ id: q.id }} /> : null}
              {q.status === 'sent' ? <p className="text-sm text-slate-700">Sent {when(q.sent_at)}, open until {when(q.expires_at)}: {q.signed_at ? `signed ${when(q.signed_at)}${q.deposit_cents ? ', deposit not paid yet' : ''}` : 'not signed yet'}</p> : null}
              {q.status === 'sent' ? <div className="space-y-2">{q.emailed ? null : <p className="text-sm font-semibold text-amber-900" data-testid="not-emailed">The last change was not emailed. The client's page already shows it.</p>}<ActionForm action={sendQuote} label={q.emailed ? 'Email it again' : 'Email it now'} tone={q.emailed ? 'quiet' : 'primary'} hidden={{ id: q.id }} /></div> : null}
              {q.status === 'accepted' ? <p className="text-sm">Booked as <Link href={`/staff/jobs/${q.job_id}`} className="font-semibold underline">job {q.job_number}</Link>{q.chosen_date ? ` for ${longDay(q.chosen_date)}` : ''}. Change its price on the job.{q.booked_by ? ` Booked by ${q.booked_by}: ${q.book_reason}.` : ''}</p> : null}
              {q.status === 'declined' ? <p className="text-sm">Declined{q.decline_reason ? `: ${q.decline_reason}` : ''}.</p> : null}
              {editable ? (
                <ActionForm action={bookQuoteNow} label="Book it now" tone="quiet" hidden={{ id: q.id }}>
                  <label className="text-sm font-semibold">Date (optional)<input type="date" name="date" className={input} /></label>
                  <label className="w-full text-sm font-semibold">Why without the client signing<input name="reason" maxLength={300} placeholder="Agreed on the phone" className={`${input} w-full`} /></label>
                </ActionForm>
              ) : null}
              {q.status === 'sent' ? <ActionForm action={withdrawQuote} label="Withdraw" tone="quiet" hidden={{ id: q.id }}><label className="w-full text-sm font-semibold">Reason the client reads (optional)<input name="reason" maxLength={300} className={`${input} w-full`} /></label></ActionForm> : null}
              {['expired', 'declined', 'withdrawn'].includes(q.status) ? <ActionForm action={reopenQuote} label="Reopen as a draft" hidden={{ id: q.id }} /> : null}
              <p className="text-sm text-slate-700">The client's page: <a className="underline" href={`/q/${q.token}`}>open the quote as the client sees it</a></p>
            </div>
          </Card>
          <Card title="Contact"><div className="text-sm">{q.email}<br /><Phone value={q.phone} kind="quote" id={q.id} none="No phone" /></div>{q.rewards ? <p className="mt-2 text-sm" data-testid="client-tier">{staffTierLine(q.rewards)}</p> : null}{q.preferred_date ? <p className="mt-2 text-sm text-slate-700">Asked for {longDay(q.preferred_date)}</p> : null}</Card>
          <Card title="History">{q.history.length ? <ul className="space-y-1 text-sm">{q.history.map((h, i) => <li key={i}>{h.summary} · {when(h.at)}</li>)}</ul> : <Empty>Nothing yet.</Empty>}</Card>
        </div>
      </div>
    </>
  );
}
