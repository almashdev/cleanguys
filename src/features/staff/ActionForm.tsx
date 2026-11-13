'use client';
import { useActionState } from 'react';
import type { ActionState } from '@/server/actions/staff';

// One form pattern for every staff action: a button, the answer in plain words beside it, and the fields kept.
export function ActionForm({ action, children, label, tone = 'primary', hidden = {} }: {
  action: (s: ActionState, f: FormData) => Promise<ActionState>; children?: React.ReactNode; label: string; tone?: 'primary' | 'quiet'; hidden?: Record<string, string>;
}) {
  const [state, run, pending] = useActionState(action, { ok: true, message: '' });
  return (
    <form action={run} className="flex flex-wrap items-end gap-3">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button type="submit" disabled={pending} className={`min-h-11 rounded-md px-4 text-sm font-semibold disabled:opacity-60 ${tone === 'primary' ? 'bg-primary text-primary-foreground' : 'border border-border bg-background text-foreground'}`}>{pending ? 'Saving' : label}</button>
      {state.message ? <p role={state.ok ? 'status' : 'alert'} className={`text-sm ${state.ok ? 'text-emerald-800' : 'text-red-800'}`}>{state.message}</p> : null}
    </form>
  );
}
