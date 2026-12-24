import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { useGift as payWithGift } from '@/server/actions/client-more';

/** "Have a gift card?" on a signed quote, a booked job's quote and an open invoice. */
export function GiftUse({ on, token }: { on: 'quote' | 'invoice'; token: string }) {
  return (
    <details className="rounded-xl border border-border bg-card p-6" data-testid="gift-use"><summary className="min-h-11 cursor-pointer content-center font-semibold text-foreground">Have a gift card?</summary>
      <div className="mt-3"><ClientForm action={payWithGift} label="Use my gift card" tone="quiet" hidden={{ token, on }}>
        <label className={labelCls}>Gift card code<input name="code" required maxLength={40} autoComplete="off" placeholder="GC-0000-0000-0000-0000" className={`${field} uppercase`} /></label>
        <label className={labelCls}>Amount to use (empty: as much as it covers)<input name="amount" inputMode="decimal" maxLength={12} className={field} /></label>
      </ClientForm></div>
    </details>
  );
}
