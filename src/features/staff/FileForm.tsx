'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';
import type { ActionState } from '@/server/actions/staff';
import { Said } from '@almash/kit/ui/said';

/** A form for a staff action that stores a file: a button, the answer in plain words beside it. */
export function FileForm({ action, label, hidden = {} }: { action: (s: ActionState, f: FormData) => Promise<ActionState>; label: string; hidden?: Record<string, string> }) {
  const [state, run, pending] = useActionState(action, { ok: true, message: '' });
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok && state.message) form.current?.reset(); }, [state]);
  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="flex flex-wrap items-end gap-3 text-sm">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="font-semibold">File (PDF, PNG or JPEG)<br /><input type="file" name="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" required className="mt-1 font-normal" /></label>
      <label className="font-semibold">What changed (optional)<br /><input name="note" maxLength={500} className="mt-1 min-h-11 rounded-md border border-slate-300 px-3 font-normal" /></label>
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="min-h-11 rounded-md border border-slate-900 px-4 text-sm font-semibold disabled:opacity-60">{pending ? 'Saving' : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-emerald-800" /> : state.message && <p role="alert" className="basis-full text-red-800">{state.message}</p>}
    </form>
  );
}
