'use client';
import { startTransition, useActionState } from 'react';
import type { ClientState } from '@/server/actions/client';

// One form pattern for what a client does: the fields, one button, and the answer in plain words beside it. What was
// typed stays when the answer is a refusal.
export function ClientForm({ action, children, label, hidden = {}, tone = 'primary', testId }: {
  action: (s: ClientState, f: FormData) => Promise<ClientState>; children?: React.ReactNode; label: string; hidden?: Record<string, string>; tone?: 'primary' | 'quiet'; testId?: string;
}) {
  const [state, run, pending] = useActionState(action, { ok: true, message: '' });
  return (
    // submitted by hand so a refusal keeps what was typed (a form action would reset the fields)
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="space-y-4" data-testid={testId}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={`inline-flex min-h-12 items-center justify-center rounded-md px-6 text-base font-semibold disabled:opacity-60 ${tone === 'primary' ? 'bg-primary text-primary-foreground hover:opacity-90' : 'border border-border bg-background text-foreground'}`}>{pending ? 'One moment' : label}</button>
        {state.message ? <p role={state.ok ? 'status' : 'alert'} className={`text-sm font-semibold ${state.ok ? 'text-emerald-800' : 'text-red-800'}`}>{state.message}</p> : null}
      </div>
    </form>
  );
}
export const field = 'mt-1 block min-h-12 w-full rounded-md border border-border bg-background px-3 text-base text-foreground';
export const labelCls = 'block text-sm font-semibold text-foreground';
