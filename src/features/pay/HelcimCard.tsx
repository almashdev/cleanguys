'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { payWithHelcim } from '@almash/kit/payments/helcim-browser';
import { settlePayment } from '@/server/actions/client';

// The card form (owner rule 2026-11-24: cards run on Helcim only): Helcim's own card window (HelcimPay.js). Card numbers
// never reach this site; the server reads the payment back from Helcim.
/** Helcim (the card processor seam): the card form opens in Helcim's own window; its answer is checked on our server. */
export function HelcimCard({ checkoutToken, link, total }: { checkoutToken: string; link: string; total: string }) {
  const router = useRouter();
  const session = useRef(checkoutToken);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  async function pay() {
    setBusy(true); setMsg('');
    const r = await payWithHelcim(session.current).catch(() => ({ ok: false, error: 'The card window did not load. Check your connection and try again.', token: session.current }));
    session.current = r.token;
    if (!r.ok) { setBusy(false); setMsg(r.error ?? 'The card was not accepted. Try another card.'); return; }
    const done = await settlePayment(link);
    setBusy(false);
    if (done.ok) router.refresh(); else setMsg(done.message || 'The payment could not be confirmed.');
  }
  return (
    <div className="space-y-3" translate="no">
      <p className="text-sm text-muted-foreground" data-testid="helcim-card">Your card details open in our card processor's secure window when you press the button.</p>
      <p role="alert" className="text-sm font-semibold text-red-800" hidden={!msg}>{msg}</p>
      <button type="button" className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-60" disabled={busy} onClick={() => void pay()}>{busy ? 'Paying' : `Pay ${total}`}</button>
    </div>
  );
}
