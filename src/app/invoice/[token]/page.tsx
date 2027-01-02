import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LookBanner } from '@/features/view-as/Banner';
import { PageShell } from '@/components/page-shell';
import { ClientForm } from '@/features/client/ClientForm';
import { server } from '@/lib/db';
import { dateTo } from '@/lib/clock';
import { pageMeta } from '@/lib/meta';
import { dollars, longDay } from '@/lib/money';
import { payInvoice } from '@/server/actions/client';
import { cardsOff } from '@/server/owed';
import { TipChoices } from '@/features/client/TipChoices';
import { GiftUse } from '@/features/client/gift/GiftUse';
import { brandName, pageBrand, privateSeo } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const name = await brandName();
  return pageMeta(await privateSeo(), { title: `Your ${name} invoice`, description: `Your ${name} invoice with every line, what is paid and what is left. Pay it by card in a minute. This page is private to the link in your email.`, path: '/invoice', noindex: true });
}

interface View { number: string; status: string; kind: string; amount_cents: number; left_cents: number; due_date: string | null; paid_at: string | null; job_number: string | null; service: string; date: string | null; first_name: string | null;
  lines: Array<{ label: string; quantity: number; total_cents: number }>; charges: Array<{ label: string; amount_cents: number; tax_cents: number }>; money: { total_cents: number; paid_cents: number; balance_cents: number }; tip?: { on: boolean; max_cents: number; choices: Array<{ pct: number; cents: number }> }; gift_cents: number; gift_ok: boolean; net_cents: number | null; tax_cents: number | null; bill_to: string | null; note: string | null; card_offer: string | null; card_note: string | null }

export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const b = await pageBrand('invoice', token);
  const i = await server<View | null>('invoice_view', { token });
  if (!i) notFound();
  const own = !i.job_number;   // to anyone, or a month of repeat visits: its own lines and its own HST
  const open = i.status !== 'paid' && i.status !== 'void';
  return (
    <PageShell title={`Invoice ${i.number}`} intro={`${i.first_name ? `Thanks, ${i.first_name}. ` : ''}${i.service}${i.job_number ? `, job ${i.job_number}` : ''}${i.date ? `, ${longDay(i.date)}` : ''}.`} trail={[['Your invoice']]} path="/invoice" seo={b.seo}>
      <LookBanner />
      <section className="rounded-xl border border-border bg-card p-6">
        <dl className="divide-y divide-border text-base">
          {i.kind === 'final' || own ? i.lines.map((l, n) => <div key={n} className="flex justify-between gap-6 py-2"><dt className="text-foreground">{l.label}{own && Number(l.quantity) !== 1 ? ` x ${l.quantity}` : ''}</dt><dd className="text-right text-foreground">{dollars(l.total_cents)}</dd></div>) : null}
          {i.charges.map((c, n) => <div key={`c${n}`} className="flex justify-between gap-6 py-2"><dt className="text-foreground">{c.label} (with HST)</dt><dd className="text-right text-foreground">{dollars(c.amount_cents + c.tax_cents)}</dd></div>)}
          {own && i.net_cents !== null ? <><div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Before tax</dt><dd className="text-right text-foreground">{dollars(i.net_cents)}</dd></div><div className="flex justify-between gap-6 py-2"><dt className="text-foreground">HST</dt><dd className="text-right text-foreground">{dollars(i.tax_cents)}</dd></div></> : null}
          {own ? null : <><div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Job total with HST</dt><dd className="text-right font-medium text-foreground">{dollars(i.money.total_cents)}</dd></div>
          <div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Paid so far</dt><dd className="text-right text-foreground">{dollars(i.money.paid_cents)}</dd></div></>}
          <div className="flex justify-between gap-6 py-3 text-lg"><dt className="font-bold text-foreground">This invoice</dt><dd className="font-bold text-foreground" data-testid="invoice-amount">{dollars(i.amount_cents)}</dd></div>
          {open && i.left_cents < i.amount_cents - i.gift_cents ? <div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Left to pay on it</dt><dd className="text-right font-medium text-foreground" data-testid="invoice-left">{dollars(i.left_cents)}</dd></div> : null}
          {i.gift_cents ? <div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Paid by gift card</dt><dd className="text-right font-medium text-foreground" data-testid="gift-paid">{dollars(i.gift_cents)}</dd></div> : null}
        </dl>
        {i.bill_to ? <p className="mt-3 text-sm text-muted-foreground">For {i.bill_to}</p> : null}
        {i.note ? <p className="mt-3 whitespace-pre-line text-sm text-foreground">{i.note}</p> : null}
        {i.due_date && open ? <p className="mt-3 text-sm text-muted-foreground">Due {longDay(i.due_date)}.{i.card_note ? ` ${i.card_note}` : ''}</p> : null}
        {b.partner ? null : <p className="mt-3"><a href={`/invoice/${token}/pdf`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">Download PDF</a></p>}
      </section>
      <div className="mt-8">
        {i.status === 'paid' ? <p role="status" data-testid="invoice-paid" className="font-semibold text-emerald-800">Paid{i.paid_at ? ` on ${dateTo(i.paid_at)}` : ''}. Thank you for choosing {b.name}.</p>
          : i.status === 'void' ? <p role="status" className="text-foreground">This invoice was cancelled. Nothing is owed on it.{b.partner ? '' : <> See <Link href="/account" className="text-primary underline">your account</Link> for the job.</>}</p>
          : <ClientForm action={payInvoice} label={`Pay ${dollars(i.left_cents)}${cardsOff() ? '' : ' by card'}`} hidden={{ token }} testId="invoice-pay">
              {i.tip?.on ? <TipChoices choices={i.tip.choices} max={i.tip.max_cents} none /> : null}
              {i.card_offer && !cardsOff() ? <label className="flex items-start gap-3 text-sm text-foreground" data-testid="save-card"><input type="checkbox" name="save_card" className="mt-0.5 h-6 w-6 shrink-0" /><span>{i.card_offer}</span></label> : null}
            </ClientForm>}
        {i.gift_ok ? <div className="mt-6"><GiftUse on="invoice" token={token} /></div> : null}
        {open && !cardsOff() ? <p className="mt-4 text-sm text-muted-foreground">Prefer e-transfer or a cheque? Reply to the invoice email and we will send the details.</p> : null}
        <p className="mt-6 text-foreground">Questions about this invoice? {b.partner ? 'Reply to the invoice email.' : <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link>}</p>
      </div>
    </PageShell>
  );
}
