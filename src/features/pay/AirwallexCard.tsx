'use client';
import { useRouter } from 'next/navigation';
import { useAirwallexCard } from '@almash/kit/payments/airwallex-card';
import { cardFormTrouble, settlePayment } from '@/server/actions/client';

// The card form (REQ-064, cards on Airwallex): Airwallex's own secure window (card, Apple Pay and Google Pay). Card numbers
// never reach this site; the server reads the payment back from Airwallex before it is held or paid.
export function AirwallexCard({ checkoutToken, link, total }: { checkoutToken: string; link: string; total: string }) {
  const router = useRouter();
  // an old page or a card window that stays empty says so, with one button that loads the form again; staff hear of it once
  const card = useAirwallexCard({ token: checkoutToken, look: { brand: 'CleanGuys', color: '#0EA5A0', onTrouble: (what) => cardFormTrouble(link, what) },
    settle: () => settlePayment(link), onPaid: () => router.refresh(), pay: `Pay ${total}` });
  return (
    <div className="space-y-3" translate="no">
      <p className="text-sm text-muted-foreground" data-testid="airwallex-card">Your card details open in our payment partner&apos;s secure window when you press the button. Apple Pay and Google Pay work too.</p>
      <p role="alert" className="text-sm font-semibold text-red-800" hidden={!card.message}>{card.message}</p>
      <button type="button" className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-60" disabled={card.busy} onClick={card.press}>{card.label}</button>
    </div>
  );
}
