import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isLinkToken, linkTokenHash, payLinkFacts, payLinkNow } from '@almash/kit/payments';
import { PageShell } from '@/components/page-shell';
import { AirwallexCard } from '@/features/pay/AirwallexCard';
import { COPY } from '@/features/subs/copy';
import { ETransferPay } from '@/features/pay/ETransferPay';
import { TestCard } from '@/features/pay/TestCard';
import { payDb, payments } from '@/integrations/payments';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { dollars } from '@/lib/money';
import { ClientForm } from '@/features/client/ClientForm';
import { sentETransfer, settlePayment } from '@/server/actions/client';
import { facts } from '@/server/facts';
import { brandName, pageBrand, privateSeo } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const name = await brandName();
  return pageMeta(await privateSeo(), { title: `Pay ${name} securely`, description: `Pay your ${name} deposit or invoice by card. Your card details go straight to the payment provider and are never seen or stored here.`, path: '/pay', noindex: true });
}

interface View { reference: string; reason: string | null; amount_cents: number; status: string; what: 'deposit' | 'invoice' | 'tip' | 'gift' | 'plan' | null; service: string; job_number: string | null; told?: boolean; back: string | null }

// The card page. The pay link is the key: it lasts two hours and shows no contact details.
export default async function PayPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ back?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  if (!isLinkToken(token)) notFound();
  const b = await pageBrand('pay', token);
  let f = await payLinkFacts(payDb, token);
  if (!f) notFound();
  // back from the bank's own check (3-D Secure): read the payment again
  if (sp.back && f.status === 'open') { await settlePayment(token); f = (await payLinkFacts(payDb, token)) ?? f; }
  let setup: ReturnType<typeof payments> | null = null;
  try { setup = payments(); } catch { setup = null; }
  // the card form, opened again when it was over, so a page opened hours later still takes the payment; one that went
  // through while nobody looked is booked here
  const now = setup && setup.mode !== 'fake' ? await payLinkNow(setup.adapter, payDb, token, f, () => settlePayment(token)) : null;
  f = now?.facts ?? f;
  const v = await server<View | null>('pay_view', { token_sha256: await linkTokenHash(token) });
  if (!v) notFound();
  const total = dollars(v.amount_cents);
  const off = !setup || setup.provider === 'off';
  // a deposit or an invoice can come by e-Transfer too, once there is an address to send it to
  const transfer = (v.what === 'deposit' || v.what === 'invoice') && Boolean((await facts()).etransfer_email.trim());
  const back = v.back ?? (b.partner ? '/' : '/account');
  return (
    <PageShell title={f.status === 'paid' ? 'Thank you, it is paid' : v.what === 'deposit' ? 'Pay your deposit' : v.what === 'tip' ? 'Pay your tip' : v.what === 'gift' ? 'Pay for your gift card' : v.what === 'plan' ? 'Pay for your plan' : 'Pay your invoice'} intro={`${v.reason ?? v.reference}: ${total}`} trail={[['Payment']]} path="/pay" seo={b.seo}>
      {f.status === 'paid' ? (
        <div role="status" data-testid="paid" className="rounded-xl border border-emerald-300 bg-emerald-50 p-6 text-emerald-950">
          <p className="font-semibold">Paid: {total}. Your receipt is on its way by email.</p>
          <p className="mt-2">{v.what === 'deposit' ? 'Your job is booked. We email you the crew and the arrival window before the day.' : v.what === 'tip' ? 'Thank you. Your tip goes to the people who did your job.' : v.what === 'gift' ? 'The gift card goes to them by email on the day you chose.' : v.what === 'plan' ? 'Pro is on for your site. It renews each month from this card until you stop it.' : `Thank you for choosing ${b.name}.`}</p>
          <Link href={back} className="mt-4 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-semibold text-primary-foreground">{v.what === 'deposit' ? 'See your booking' : v.what === 'tip' ? 'Back to the tip page' : v.what === 'gift' ? 'Back to gift cards' : v.what === 'plan' ? 'Back to your site' : 'See your invoice'}</Link>
        </div>
      ) : f.status !== 'open' ? (
        <div role="status" className="rounded-xl border border-border bg-card p-6"><p className="text-foreground">{v.what === 'deposit' || v.what === 'invoice' ? `This payment link is closed: it was replaced by a newer one, the amount changed, or its two hours are over. Nothing was taken with it. ${v.what === 'deposit' ? 'Your quote' : 'Your invoice'} shows what is due now.` : `This payment link is no longer open. Start again from ${v.what === 'gift' ? 'the gift card page' : v.what === 'plan' ? 'My site in your portal' : 'the tip page'}.`}</p>
          <Link href={back} className="mt-4 inline-flex min-h-12 items-center rounded-md bg-primary px-6 font-semibold text-primary-foreground">{v.what === 'deposit' ? 'Open your quote' : v.what === 'invoice' ? 'Open your invoice' : 'Go back'}</Link></div>
      ) : (
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-heading text-xl font-bold text-foreground">{off && v.what !== 'plan' ? 'Interac e-Transfer' : 'Card'}</h2>
          <div className="mt-4">
            {setup?.mode === 'fake' ? <TestCard link={token} total={total} />
              : now?.checking ? <p role="status" className="text-foreground">Your payment is being checked. Please do not pay again. We email you when it is done.</p>
              : setup?.provider === 'airwallex' && now?.intent?.clientSecret ? <AirwallexCard checkoutToken={now.intent.clientSecret} link={token} total={total} />
              : !setup || setup.provider === 'off' ? v.what === 'plan' ? <p role="status">{COPY.plan.cardsOff}</p> : <ETransferPay reference={v.job_number ?? v.reference} amountCents={v.amount_cents} what={v.what === 'deposit' ? 'your deposit' : v.what === 'tip' ? 'your tip' : v.what === 'gift' ? 'for your gift card' : 'your invoice'} />
              : <p role="alert" className="font-semibold text-red-800">The card form could not be shown. Reload the page in a moment.</p>}
          </div>
          {off ? null : <p className="mt-4 text-sm text-muted-foreground">Your card details go straight to the payment provider. {b.name} never sees or stores the card number.</p>}
          {transfer && !off && !v.told && !now?.checking ? <div className="mt-8 border-t border-border pt-6"><h2 className="mb-3 font-heading text-xl font-bold text-foreground">Or send an Interac e-Transfer</h2><ETransferPay also reference={v.job_number ?? v.reference} amountCents={v.amount_cents} what="" /></div> : null}
          {transfer && !now?.checking ? <div className="mt-6" data-testid="etransfer-sent">{v.told ? <p role="status" className="font-semibold text-emerald-800">You told us it is sent. We check the bank and email you a receipt. There is nothing more to do.</p>
            : <ClientForm action={sentETransfer} label="I sent the e-Transfer" tone="quiet" hidden={{ link: token }} />}</div> : null}
          {v.what === 'plan' ? <p className="mt-4 text-sm text-foreground" data-testid="plan-terms">This card is kept by the payment provider and charged {total} each month until you stop Pro on My site. Months already paid are not refunded.</p> : null}
        </div>
      )}
    </PageShell>
  );
}
