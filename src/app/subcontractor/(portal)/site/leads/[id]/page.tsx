import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, PageTitle, Pill, when } from '@/features/staff/ui';
import { dollars, longDay } from '@/lib/money';
import { sendPartnerQuote } from '@/server/actions/sub';
import { subCall } from '@/server/sub';
import { phoneDisplay } from '@/server/facts';

interface Lead { id: string; number: string; name: string; email: string; phone: string | null; address: string | null; city: string | null; postal: string | null; service: string; preferred_date: string | null; notes: string | null; status: string; created_at: string;
  from_cents: number | null; floor_cents: number | null; quote: { number: string; status: string; total_cents: number; tax_cents: number; deposit_cents: number; sent_at: string | null; lines: Array<{ label: string; quantity: number; total_cents: number }> } | null }
const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';

// A request from the company's own site, and the quote it sends: the client gets it by email in the company's name
// and books, signs and pays on the company's site.
export default async function SiteLead({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const l = await subCall<Lead | null>('wl_lead_get', { id });
  if (!l) notFound();
  const canQuote = !l.quote || !['sent', 'accepted'].includes(l.quote.status);
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/subcontractor/site" className="text-teal-800 underline">My site</Link> / {l.number}</p>
      <PageTitle title={`${l.service} for ${l.name}`} sub={`Request ${l.number} · ${when(l.created_at)}`} />
      <div className="space-y-6">
        <Card title="The request" action={<Pill value={l.status} />}>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-700">Client</dt><dd className="font-semibold">{l.name} · {l.email}{l.phone ? ` · ${phoneDisplay(l.phone)}` : ''}</dd></div>
            <div><dt className="text-slate-700">Property</dt><dd className="font-semibold">{[l.address, l.city, l.postal].filter(Boolean).join(', ')}</dd></div>
            <div><dt className="text-slate-700">Preferred date</dt><dd className="font-semibold">{l.preferred_date ? longDay(l.preferred_date) : 'Any'}</dd></div>
          </dl>
          {l.notes ? <p className="mt-3 whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm">{l.notes}</p> : null}
        </Card>
        {l.quote ? (
          <Card title={`Quote ${l.quote.number}`} action={<Pill value={l.quote.status} />}>
            <ul className="space-y-1 text-sm">{l.quote.lines.map((x, i) => <li key={i} className="flex justify-between"><span>{x.label}</span><span>{dollars(x.total_cents)}</span></li>)}</ul>
            <p className="mt-2 text-sm font-semibold">Total with HST {dollars(l.quote.total_cents)}{l.quote.deposit_cents ? `, deposit ${dollars(l.quote.deposit_cents)}` : ''}</p>
          </Card>) : null}
        {canQuote ? (
          <Card title="Send the quote">
            <p className="mb-3 text-sm text-slate-700">Prices before tax. HST is added for the client. {l.floor_cents ? `The price before tax cannot be below ${dollars(l.floor_cents)}.` : ''}</p>
            <ActionForm action={sendPartnerQuote} label="Send the quote" hidden={{ id: l.id }}>
              <div className="w-full space-y-3">{[0, 1, 2].map((i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_6rem_8rem]">
                  <label className="text-sm font-semibold">Line {i + 1} work<input name="label" required={i === 0} defaultValue={i === 0 ? l.service : ''} maxLength={120} className={input} /></label>
                  <label className="text-sm font-semibold">Line {i + 1} quantity<input name="quantity" inputMode="decimal" defaultValue="1" className={input} /></label>
                  <label className="text-sm font-semibold">Line {i + 1} price each ($)<input name="unit" inputMode="decimal" required={i === 0} defaultValue={i === 0 && l.from_cents ? (l.from_cents / 100).toFixed(2) : ''} className={input} /></label>
                </div>))}</div>
              <label className="w-full text-sm font-semibold">Note for the client (optional)<textarea name="note" maxLength={1000} rows={2} className={`${input} py-2`} /></label>
            </ActionForm>
          </Card>) : null}
      </div>
    </>
  );
}
