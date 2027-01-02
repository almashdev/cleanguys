import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LookBanner } from '@/features/view-as/Banner';
import { PageShell } from '@/components/page-shell';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { GiftUse } from '@/features/client/gift/GiftUse';
import { server } from '@/lib/db';
import { dateTo } from '@/lib/clock';
import { pageMeta } from '@/lib/meta';
import { dollars, longDay } from '@/lib/money';
import { acceptQuote, applyCode, askQuoteAgain, declineQuote, payDeposit, pickNewDay } from '@/server/actions/client';
import { brandName, pageBrand, privateSeo } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const name = await brandName();
  return pageMeta(await privateSeo(), { title: `Your ${name} quote`, description: `Your ${name} quote: the work, the price with HST, and booking online in three steps. This page is private to the link in your email.`, path: '/q', noindex: true });
}

interface Line { label: string; quantity: number; unit_cents: number; total_cents: number; kind: string }
interface View {
  number: string; status: string; asked_again: boolean; day_passed: boolean; told: boolean; name: string | null; service: string; address: { line1?: string; city?: string; postal?: string } | null; open: boolean; min_date: string; chosen_date: string | null; preferred_date: string | null;
  subtotal_cents: number; rush: boolean; rush_cents: number; rush_pct: number; discount_code: string | null; discount_cents: number; discount_label: string | null; override_cents: number | null; tax_cents: number; tax_rate_bp: number;
  total_cents: number; deposit_cents: number; needs_deposit: boolean; note: string | null; expires_at: string | null; signed_at: string | null; deposit_paid_at: string | null; job_number: string | null;
  decline_reason: string | null; lines: Line[]; cancel: { free_hours: number; late_hours: number; mid_pct: number; late_pct: number }; updates: Array<{ label: string; at: string }>; gift_cents: number; gift_ok: boolean; deposit_back: boolean; deposit_left_cents: number;
}

// The client's quote, by the private link in the quote email: the work and the price, then three steps to book
// (a date, the service agreement, the deposit on a large job). Every rule is checked again in the database.
export default async function QuotePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ signed?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const b = await pageBrand('quote', token);
  const q = await server<View | null>('quote_view', { token });
  if (!q) notFound();
  const first = (q.name ?? '').split(' ')[0];
  const addr = [q.address?.line1, q.address?.city, q.address?.postal].filter(Boolean).join(', ');
  const rows: Array<[string, string]> = [
    ...q.lines.map((l) => [`${l.label}${Number(l.quantity) !== 1 ? ` (${Number(l.quantity)} x ${dollars(l.unit_cents)})` : ''}`, dollars(l.total_cents)] as [string, string]),
    ...(q.rush_cents ? [[`Rush, ${q.rush_pct}%`, dollars(q.rush_cents)] as [string, string]] : []),
    ...(q.discount_cents ? [[q.discount_label ?? 'Discount', `minus ${dollars(q.discount_cents)}`] as [string, string]] : []),
    ...(q.override_cents ? [['Your price', dollars(q.override_cents)] as [string, string]] : []),
    [`HST ${q.tax_rate_bp / 100}%`, dollars(q.tax_cents)]
  ];
  // what of the deposit is in already, by gift card or a part payment
  const paidPart = q.deposit_cents - q.deposit_left_cents, other = paidPart - q.gift_cents;
  const step = q.status === 'accepted' ? 4 : q.signed_at ? 3 : 1;
  return (
    <PageShell title={`Quote ${q.number}`} intro={first ? `Thanks, ${first}. Here is your quote for ${q.service.toLowerCase()}.` : `Here is your quote for ${q.service.toLowerCase()}.`} trail={[['Your quote']]} path="/q" seo={b.seo}>
      <LookBanner />
      <div className="space-y-10">
        <section aria-labelledby="price" className="rounded-xl border border-border bg-card p-6">
          <h2 id="price" className="font-heading text-2xl font-bold text-foreground">The work and the price</h2>
          {addr ? <p className="mt-2 text-muted-foreground">At {addr}</p> : null}
          <dl className="mt-4 divide-y divide-border text-base">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6 py-2"><dt className="text-foreground">{k}</dt><dd className="text-right font-medium text-foreground">{v}</dd></div>)}
            <div className="flex justify-between gap-6 py-3 text-lg"><dt className="font-bold text-foreground">Total</dt><dd className="font-bold text-foreground" data-testid="quote-total">{dollars(q.total_cents)}</dd></div>
            {q.deposit_cents ? <div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Deposit to book</dt><dd className="font-medium text-foreground">{dollars(q.deposit_cents)}</dd></div> : null}
            {q.gift_cents ? <div className="flex justify-between gap-6 py-2"><dt className="text-foreground">Paid by gift card</dt><dd className="font-medium text-foreground" data-testid="gift-paid">{dollars(q.gift_cents)}</dd></div> : null}
          </dl>
          {q.note ? <p className="mt-4 whitespace-pre-wrap rounded-md bg-secondary p-4 text-foreground">{q.note}</p> : null}
          {q.open && q.expires_at ? <p className="mt-4 text-sm text-muted-foreground">This quote is open until {dateTo(q.expires_at)}.</p> : null}
        </section>

        {q.status === 'accepted' ? (
          <section role="status" data-testid="quote-booked" className="rounded-xl border border-emerald-300 bg-emerald-50 p-6 text-emerald-950">
            <h2 className="font-heading text-2xl font-bold">You are booked</h2>
            <p className="mt-2">Job {q.job_number} is booked{q.chosen_date ? ` for ${longDay(q.chosen_date)}` : ''}. We email you the crew and the arrival window before the day.</p>
            {b.partner ? <p className="mt-2">Every update comes by email. For a change, reply to any of our emails.</p> : <p className="mt-2">Follow it, ask for changes and pay the balance in <Link href="/account" className="font-semibold underline">your account</Link>.</p>}
            {q.deposit_back ? <div className="mt-4 space-y-3 text-foreground" data-testid="deposit-back">{q.told ? <p>You told us the {dollars(q.deposit_left_cents)} e-Transfer is sent. We check the bank and email you a receipt.</p>
              : <><p>Your day is kept. The {dollars(q.deposit_left_cents)} deposit still has to come in.</p><ClientForm action={payDeposit} label={`Pay the ${dollars(q.deposit_left_cents)} deposit`} hidden={{ token }} testId="deposit-form" /></>}</div> : null}
          </section>
        ) : !q.open ? (
          <section role="status" className="rounded-xl border border-border bg-card p-6" data-testid="quote-closed"><h2 className="font-heading text-2xl font-bold">{q.status === 'pending' ? 'We are updating this quote' : 'This quote is closed'}</h2>
            <p className="mt-2 text-foreground">{q.status === 'pending' ? 'We are preparing a new version. It comes by email, and this page shows it at once.' : q.status === 'declined' ? 'You declined it. Changed your mind? Ask for it again and we check the price and send a fresh one.' : q.status === 'withdrawn' ? 'We took it back, so it cannot be booked. Ask for it again and we send a fresh one.' : 'Its last day has passed. Ask for it again and we check the price and send a fresh one.'}</p>
            {q.status === 'pending' ? null : q.asked_again ? <p className="mt-4 font-semibold text-emerald-800" data-testid="asked-again">You asked for a fresh quote. We send it by email within one business day.</p>
              : <div className="mt-4"><ClientForm action={askQuoteAgain} label="Send me a fresh quote" hidden={{ token }} testId="ask-again" /></div>}
          </section>
        ) : (
          <section aria-labelledby="book" className="rounded-xl border border-border bg-card p-6">
            <h2 id="book" className="font-heading text-2xl font-bold text-foreground">Book it in {q.deposit_cents ? 'three' : 'two'} steps</h2>
            <ol className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
              {['Pick your date', 'Sign the agreement', ...(q.deposit_cents ? ['Pay the deposit'] : [])].map((t, i) => <li key={t} className={`rounded-full px-3 py-1 ${step > i + 1 ? 'bg-emerald-100 text-emerald-900' : step === i + 1 ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground'}`}>{i + 1}. {t}</li>)}
            </ol>
            {sp.signed && q.signed_at ? <p role="status" className="mt-4 font-semibold text-emerald-800">Thank you, the agreement is signed.</p> : null}
            {!q.signed_at ? (
              <div className="mt-6">
                <ClientForm action={acceptQuote} label="Continue to the agreement" hidden={{ token }} testId="accept-form">
                  <label className={labelCls}>The date you would like us to come<input type="date" name="date" required min={q.min_date} defaultValue={q.chosen_date ?? (q.preferred_date && q.preferred_date >= q.min_date ? q.preferred_date : '')} className={field} /></label>
                  <p className="text-sm text-muted-foreground">We confirm the crew and the arrival window by email. Weather can move a date; we then offer the next available day at the same price.</p>
                  <label className="flex items-start gap-3 text-base text-foreground"><input type="checkbox" name="terms" className="mt-1 h-5 w-5" /><span>I accept the {b.partner ? 'service terms in the agreement I sign next' : <Link href="/terms" className="text-primary underline">service terms</Link>}, including the cancellation terms: free up to {q.cancel.free_hours} hours before, {q.cancel.mid_pct}% of the total kept from the deposit between {q.cancel.free_hours} and {q.cancel.late_hours} hours, {q.cancel.late_pct}% under {q.cancel.late_hours} hours.</span></label>
                </ClientForm>
              </div>
            ) : q.day_passed ? (
              <div className="mt-6 space-y-4" data-testid="new-day">
                <p className="text-foreground">The day you picked, {longDay(q.chosen_date)}, has passed. Pick a new day. Your price and your signature stay as they are.</p>
                <ClientForm action={pickNewDay} label="Save the new day" hidden={{ token }}><label className={labelCls}>New day<input type="date" name="date" required min={q.min_date} className={field} /></label></ClientForm>
              </div>
            ) : q.told ? (
              <p role="status" className="mt-6 text-foreground">You told us the {dollars(q.deposit_left_cents)} e-Transfer is sent. We check the bank, then book your day and email you.</p>
            ) : q.needs_deposit ? (
              <div className="mt-6 space-y-3">
                <p className="text-foreground">Last step: the {dollars(q.deposit_cents)} deposit{q.gift_cents ? `, with ${dollars(q.gift_cents)} already paid by gift card` : ''}{other > 0 ? `, with ${dollars(other)} already received` : ''}. It counts toward your total; the balance is invoiced when the job is done.</p>
                <ClientForm action={payDeposit} label={paidPart > 0 ? `Pay the other ${dollars(q.deposit_left_cents)}` : `Pay the ${dollars(q.deposit_cents)} deposit`} hidden={{ token }} testId="deposit-form" />
              </div>
            ) : null}
            {!q.signed_at && !q.override_cents ? (
              <details className="mt-8"><summary className="cursor-pointer font-semibold text-foreground">Have a promo or prize code?</summary>
                <div className="mt-3"><ClientForm action={applyCode} label="Apply code" tone="quiet" hidden={{ token }}><label className={labelCls}>Code<input name="code" maxLength={20} autoComplete="off" className={`${field} uppercase`} /></label></ClientForm></div>
              </details>
            ) : null}
            {!q.signed_at ? (
              <details className="mt-4"><summary className="cursor-pointer font-semibold text-foreground">Not for you?</summary>
                <div className="mt-3"><ClientForm action={declineQuote} label="Decline this quote" tone="quiet" hidden={{ token }}><label className={labelCls}>What would make it work? (optional)<textarea name="reason" rows={2} maxLength={500} className={`${field} py-2`} /></label></ClientForm></div>
              </details>
            ) : null}
          </section>
        )}

        {q.gift_ok ? <GiftUse on="quote" token={token} /> : null}
        {q.updates.length ? (
          <section aria-labelledby="updates"><h2 id="updates" className="font-heading text-xl font-bold text-foreground">Updates</h2>
            <ul className="mt-3 space-y-1 text-foreground">{q.updates.map((u, i) => <li key={i}><span className="text-muted-foreground">{dateTo(u.at)}</span> {u.label}</li>)}</ul></section>
        ) : null}
        <p className="text-foreground">Questions about the price or the date? {b.partner ? (b.site?.email ? <a href={`mailto:${b.site.email}`} className="text-primary underline">Write to {b.name}</a> : `Write to ${b.name}`) : <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link>} or reply to the quote email.</p>
      </div>
    </PageShell>
  );
}
