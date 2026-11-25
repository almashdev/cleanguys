'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import type { ActionState } from '@/server/actions/staff';

// One form pattern for every staff action: a button, the answer in plain words beside it, and the fields kept.
export function ActionForm({ action, children, label, tone = 'primary', hidden = {}, guide }: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>; children?: React.ReactNode; label: string; tone?: 'primary' | 'quiet'; hidden?: Record<string, string>; guide?: string;
}) {
  const [state, run, pending] = useActionState(action, { ok: true, message: '' });
  const form = useRef<HTMLFormElement>(null);
  // submitted by hand so a refusal keeps what was typed; a form that went through is cleared
  useEffect(() => { if (state.ok && state.message) form.current?.reset(); }, [state]);
  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="flex flex-wrap items-end gap-3">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} data-guide={guide} className={`min-h-11 rounded-md px-4 text-sm font-semibold disabled:opacity-60 ${tone === 'primary' ? 'bg-primary text-primary-foreground' : 'border border-border bg-background text-foreground'}`}>{pending ? 'Saving' : label}</button>
      {state.message ? <p role={state.ok ? 'status' : 'alert'} className={`text-sm ${state.ok ? 'text-emerald-800' : 'text-red-800'}`}>{state.message}</p> : null}
    </form>
  );
}
