'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import type { ActionState } from '@/server/actions/staff';
import { Said } from '@almash/kit/ui/said';
import { Choices } from '@/features/ready/Choices';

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
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} data-guide={guide} className={`min-h-11 min-w-11 rounded-md px-4 text-sm font-semibold disabled:opacity-60 ${tone === 'primary' ? 'bg-primary text-primary-foreground' : 'border border-border bg-background text-foreground'}`}>{pending ? 'Saving' : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="text-sm text-emerald-800" /> : state.message && <p role="alert" className="text-sm text-red-800">{state.message}</p>}
      {state.choices?.length ? <Choices title="Available instead" list={state.choices} hint="Fills the form. Nothing is saved until you press the button." onPick={(set) => {
        for (const [k, v] of Object.entries(set)) { const el = form.current?.elements.namedItem(k); if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = v; }
      }} /> : null}
    </form>
  );
}
