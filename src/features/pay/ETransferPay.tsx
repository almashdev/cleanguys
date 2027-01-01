import { eTransferSteps } from '@almash/kit/payments';
import { facts } from '@/server/facts';

// How to pay by Interac e-Transfer, instead of a card form when cards are off (the card processor seam, kit
// payments/provider.ts) or under it (also): the e-Transfer email (Settings, etransfer_email), the job or invoice number as the message and
// the exact amount. Finance records it when it arrives (Accounting, record a payment) and the client is emailed.
export async function ETransferPay({ reference, amountCents, what, also = false }: { reference: string; amountCents: number; what: string; also?: boolean }) {
  const f = await facts();
  const s = eTransferSteps({ email: f.etransfer_email, reference, amountCents });
  return (
    <div className="space-y-3" data-testid="etransfer">
      {also ? null : <p className="text-foreground"><strong>Card payments are paused for a short while.</strong> Pay {what} by Interac e-Transfer instead.</p>}
      {s ? <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>
        : <p className="text-sm text-foreground">Write to <a className="underline" href={`mailto:${f.support_email}`}>{f.support_email}</a> with {reference} and we will send you a way to pay. Nothing has been charged.</p>}
    </div>
  );
}
