'use client';
import { startTransition, useActionState, useState } from 'react';
import { Turnstile } from '@/features/forms/Turnstile';
import { sendClientLink, type LoginState } from '@/server/actions/client-login';
import { field, labelCls } from './fields';

// Sign-in for clients and for the older crew portal: the address, then a one-use link by email. No password.
const FAILED = 'That did not go through. Check your connection and try again.';

export function EmailLinkForm({ next }: { next?: string | null }) {
  const [email, setEmail] = useState('');
  const [again, setAgain] = useState<LoginState | null>(null);
  const [state, send, sending] = useActionState(async (s: LoginState, f: FormData) => { try { return await sendClientLink(s, f); } catch { return { ok: false, message: FAILED }; } }, { ok: false, message: '' });
  if (state.ok && again !== state) return (
    <div role="status" className="rounded-md border border-teal-200 bg-teal-50 p-4 text-foreground">
      <p className="font-semibold">Check your email</p>
      <p className="mt-1 text-base">We sent a sign-in link to <strong className="break-all">{state.message}</strong>. It works once, for 15 minutes.</p>
      <button type="button" onClick={() => setAgain(state)} className="mt-3 min-h-11 text-sm font-semibold text-teal-800 underline">Use another address or send it again</button>
    </div>
  );
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => send(f)); }} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className={labelCls}>Email address<input name="email" type="email" required autoComplete="email" inputMode="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={field} /></label>
      <Turnstile action="client_login" />
      {!state.ok && state.message && !sending ? <p role="alert" className="text-sm font-semibold text-red-800">{state.message}</p> : null}
      <button type="submit" disabled={sending} title={sending ? 'One moment: this is still working.' : undefined} className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60">{sending ? 'Sending' : 'Email me a sign-in link'}</button>
    </form>
  );
}
