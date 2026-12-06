'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { payWithAirwallex } from '@almash/kit/payments/airwallex-browser';
import { settlePayment } from '@/server/actions/client';

// The card form (REQ-064, cards on Airwallex): Airwallex's own secure window (card, Apple Pay and Google Pay). Card numbers
// never reach this site; the server reads the payment back from Airwallex before it is held or paid.
export function AirwallexCard({ checkoutToken, link, total }: { checkoutToken: string; link: string; total: string }) {
  const router = useRouter();
  const session = useRef(checkoutToken);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  async function pay() {
    setBusy(true); setMsg('');
    const r = await payWithAirwallex(session.current, { brand: 'CleanGuys', color: '#0EA5A0' }).catch(() => ({ ok: false, error: 'The payment window did not load. Check your connection and try again.' }));
    if (!r.ok) { setBusy(false); setMsg(r.error ?? 'The card was not accepted. Try another card.'); return; }
    const done = await settlePayment(link);
    setBusy(false);
    if (done.ok) router.refresh(); else setMsg(done.message || 'The payment could not be confirmed.');
  }
  return (
    <div className="space-y-3" translate="no">
      <p className="text-sm text-muted-foreground" data-testid="airwallex-card">Your card details open in our payment partner&apos;s secure window when you press the button. Apple Pay and Google Pay work too.</p>
      <p role="alert" className="text-sm font-semibold text-red-800" hidden={!msg}>{msg}</p>
      <button type="button" className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-60" disabled={busy} onClick={() => void pay()}>{busy ? 'Paying' : `Pay ${total}`}</button>
    </div>
  );
}
