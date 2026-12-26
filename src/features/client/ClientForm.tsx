'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import { KeepForm, forgetKept } from '@almash/kit/forms/keep';
import type { ClientState } from '@/server/actions/client';
import { Said } from '@almash/kit/ui/said';
import { Choices } from '@/features/ready/Choices';

// One form pattern for what a client does: the fields, one button, and the answer in plain words beside it. What was
// typed stays when the answer is a refusal.
export function ClientForm({ action, children, label, hidden = {}, tone = 'primary', testId, keep }: {
  action: (s: ClientState, f: FormData) => Promise<ClientState>; children?: React.ReactNode; label: string; hidden?: Record<string, string>; tone?: 'primary' | 'quiet'; testId?: string;
  /** a public form's name: what was typed stays in the visitor's browser for a day */ keep?: string;
}) {
  const [state, run, pending] = useActionState(action, { ok: true, message: '' });
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (keep && state.ok && state.message) forgetKept(keep); }, [keep, state]);
  return (
    // submitted by hand so a refusal keeps what was typed (a form action would reset the fields)
    <form ref={form} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="space-y-4" data-testid={testId}>
      {keep ? <KeepForm name={keep} /> : null}
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`inline-flex min-h-12 items-center justify-center rounded-md px-6 text-base font-semibold disabled:opacity-60 ${tone === 'primary' ? 'bg-primary text-primary-foreground hover:opacity-90' : 'border border-border bg-background text-foreground'}`}>{pending ? 'One moment' : label}</button>
        {state.ok ? <Said text={state.message} at={state} className="text-sm font-semibold text-emerald-800" /> : state.message && <p role="alert" className="text-sm font-semibold text-red-800">{state.message}</p>}
      </div>
      {state.choices?.length ? <Choices title="Ask for" list={state.choices} onPick={(set) => {
        const f = new FormData(form.current!); for (const [k, v] of Object.entries(set)) f.set(k, v);
        startTransition(() => run(f));
      }} /> : null}
    </form>
  );
}
