'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { payWithHelcim } from '@almash/kit/payments/helcim-browser';
import { settlePayment } from '@/server/actions/client';

// The payment provider's card form (Stripe's Payment Element, in Stripe's own frame: card numbers never reach this
// site). Loaded only on the pay page. After the card is confirmed the server reads the payment back from Stripe.
interface StripeLike { elements(o: { clientSecret: string; appearance?: unknown }): { create(kind: 'payment'): { mount(el: HTMLElement): void } }; confirmPayment(o: { elements: unknown; redirect: 'if_required'; confirmParams: { return_url: string } }): Promise<{ error?: { message?: string } }> }
export function StripeCard({ publishableKey, clientSecret, link, total, nonce, provider = 'stripe' }: { publishableKey: string; clientSecret: string; link: string; total: string; nonce?: string; provider?: 'stripe' | 'helcim' }) {
  if (provider === 'helcim') return <HelcimCard checkoutToken={clientSecret} link={link} total={total} />;
  return <StripeBox publishableKey={publishableKey} clientSecret={clientSecret} link={link} total={total} nonce={nonce} />;
}

/** Helcim (the card processor seam): the card form opens in Helcim's own window; its answer is checked on our server. */
function HelcimCard({ checkoutToken, link, total }: { checkoutToken: string; link: string; total: string }) {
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

function StripeBox({ publishableKey, clientSecret, link, total, nonce }: { publishableKey: string; clientSecret: string; link: string; total: string; nonce?: string }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const stripe = useRef<StripeLike | null>(null), elements = useRef<unknown>(null);
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  useEffect(() => {
    const s = document.createElement('script');
    s.src = 'https://js.stripe.com/v3'; s.async = true; if (nonce) s.nonce = nonce;
    s.onload = () => {
      const make = (window as unknown as { Stripe?: (k: string) => StripeLike }).Stripe;
      if (!make || !box.current) { setMsg('The card form did not load. Reload the page.'); return; }
      stripe.current = make(publishableKey);
      const el = stripe.current.elements({ clientSecret, appearance: { theme: 'stripe', variables: { colorPrimary: '#0B7F7B', borderRadius: '8px' } } });
      elements.current = el; el.create('payment').mount(box.current); setReady(true);
    };
    s.onerror = () => setMsg('The card form did not load. Check your connection and reload the page.');
    document.head.appendChild(s);
    return () => { s.remove(); };
  }, [publishableKey, clientSecret, nonce]);
  async function pay() {
    if (!stripe.current || !elements.current) return;
    setBusy(true); setMsg('');
    const r = await stripe.current.confirmPayment({ elements: elements.current, redirect: 'if_required', confirmParams: { return_url: `${location.origin}/pay/${link}?back=1` } });
    if (r.error) { setBusy(false); setMsg(r.error.message ?? 'The card was not accepted. Try another card.'); return; }
    const done = await settlePayment(link);
    setBusy(false);
    if (done.ok) router.refresh(); else setMsg(done.message || 'The payment could not be confirmed.');
  }
  return (
    <div className="space-y-3" translate="no">
      <div ref={box} data-testid="card-frame" />
      <p role="alert" className="text-sm font-semibold text-red-800" hidden={!msg}>{msg}</p>
      <button type="button" className="inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-60" disabled={!ready || busy} onClick={() => void pay()}>{busy ? 'Paying' : `Pay ${total}`}</button>
    </div>
  );
}
