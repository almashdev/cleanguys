'use client';
import { useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { publicClientEnv } from '@/lib/public-client';
import { field, labelCls } from './fields';

// Sign-in for clients and for the older crew portal: the address, then a one-use link by email. No password. The link must
// open in this browser, because the browser keeps the other half of the key.
const TOO_MANY = 'You asked for a link a few times. Wait a minute and try again.';
const NOT_SENT = 'We could not send the link. Check the address and try again.';
const OFF = 'Sign-in is not available right now. Try again in a few minutes, or call us.';

export function EmailLinkForm({ notice, next }: { notice?: string; next?: string | null }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'ask' | 'sending' | 'sent'>('ask');
  const [error, setError] = useState('');
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!publicClientEnv().supabaseUrl) { setError(OFF); return; }
    setState('sending');
    try {
      const { error: no } = await createBrowserClient().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ''}` } });
      if (no) { setError(no.status === 429 ? TOO_MANY : no.status && no.status < 500 ? NOT_SENT : OFF); setState('ask'); return; }
      setState('sent');
    } catch { setError(OFF); setState('ask'); }
  }
  if (state === 'sent') return (
    <div role="status" className="rounded-md border border-teal-200 bg-teal-50 p-4 text-foreground">
      <p className="font-semibold">Check your email</p>
      <p className="mt-1 text-base">We sent a sign-in link to <strong className="break-all">{email.trim()}</strong>. Open it on this device. It works once.</p>
      <button type="button" onClick={() => setState('ask')} className="mt-3 min-h-11 text-sm font-semibold text-teal-800 underline">Use another address or send it again</button>
    </div>
  );
  return (
    <form onSubmit={send} className="space-y-4">
      {notice && !error ? <p role="status" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{notice}</p> : null}
      <label className={labelCls}>Email address<input name="email" type="email" required autoComplete="email" inputMode="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={field} /></label>
      {error ? <p role="alert" className="text-sm font-semibold text-red-800">{error}</p> : null}
      <button type="submit" disabled={state === 'sending'} title={state === 'sending' ? 'One moment: this is still working.' : undefined} className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60">{state === 'sending' ? 'Sending' : 'Email me a sign-in link'}</button>
    </form>
  );
}
