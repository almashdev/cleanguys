'use client';
import { useState } from 'react';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { KeepForm, forgetKept } from '@almash/kit/forms/keep';
import { CaptureForm, captureSent } from '@almash/kit/leads/capture';
import { visitorIds } from '@/features/track/ids';
import { Turnstile } from './Turnstile';

// The contact form: a message becomes a lead with a follow-up To-do. What is missing is listed beside the button and
// what was typed stays.
export function ContactForm() {
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) ?? '').trim();
    const missing: string[] = [];
    if (!v('email') && !v('phone')) missing.push('Add a phone number or an email address.');
    if (v('message').length < 5) missing.push('Write your message.');
    if (missing.length) { setProblems(missing); return; }
    setProblems([]); setSending(true);
    try {
      const res = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: v('name'), email: v('email'), phone: v('phone'), message: v('message'), company_website: v('company_website'), turnstile: v('turnstile'), path: location.pathname, visitor: visitorIds().vid }) });
      const r = (await res.json()) as { ok: boolean; message: string };
      if (r.ok) { captureSent('contact'); forgetKept('contact'); setDone(r.message); } else setProblems([r.message]);
    } catch { setProblems(['Nothing was sent. Check your connection and try again, or call us.']); }
    finally { setSending(false); }
  }
  if (done) return <p role="status" className="rounded-xl border border-primary/20 bg-primary/10 p-6 text-lg text-foreground">{done}</p>;
  const field = 'mt-2 w-full rounded-md border border-input bg-background px-3 py-3 text-lg';
  return (
    <form onSubmit={send} noValidate className="space-y-5">
      <KeepForm name="contact" /><CaptureForm form="contact" />
      <div className="hidden" aria-hidden="true"><label htmlFor="c_company_website">Company website</label><input id="c_company_website" name="company_website" tabIndex={-1} autoComplete="off" /></div>
      <div><label htmlFor="c_name" className="text-lg font-medium">Name</label><input id="c_name" name="name" autoComplete="name" className={field} /></div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div><label htmlFor="c_phone" className="text-lg font-medium">Phone number</label><input id="c_phone" name="phone" type="tel" autoComplete="tel" className={field} /></div>
        <div><label htmlFor="c_email" className="text-lg font-medium">Email address</label><input id="c_email" name="email" type="email" autoComplete="email" className={field} /><AppleRelayNote inputId="c_email" className="text-sm" /></div>
      </div>
      <div><label htmlFor="c_message" className="text-lg font-medium">Message</label><textarea id="c_message" name="message" rows={5} maxLength={2000} className={field} /></div>
      <Turnstile action="contact" />
      {problems.length > 0 ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-lg text-destructive"><ul className="list-disc pl-6">{problems.map((p) => <li key={p}>{p}</li>)}</ul></div> : null}
      <button type="submit" disabled={sending} title={sending ? 'One moment: this is still working.' : undefined} className="min-h-14 w-full rounded-md bg-primary px-6 text-xl font-semibold text-primary-foreground disabled:opacity-60">{sending ? 'Sending your message' : 'Send message'}</button>
    </form>
  );
}
