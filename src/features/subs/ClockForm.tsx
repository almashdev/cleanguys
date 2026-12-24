'use client';
import { useActionState, useRef } from 'react';
import type { SubState } from '@/server/actions/sub';
import { Said } from '@almash/kit/ui/said';

// Clock in or out on a job. The phone's place is asked once and sent when given; without it the clock still works.
// `label` names another step that keeps the place the same way (the older crew portal's steps).
export function ClockForm({ action, id, mode, label }: { action: (s: SubState, f: FormData) => Promise<SubState>; id: string; mode: 'in' | 'out'; label?: string }) {
  const [state, run, pending] = useActionState(action, { ok: true, message: '' });
  const form = useRef<HTMLFormElement>(null);
  const lat = useRef<HTMLInputElement>(null); const lng = useRef<HTMLInputElement>(null);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    if (lat.current?.value || !('geolocation' in navigator)) return;
    e.preventDefault();
    const go = () => form.current?.requestSubmit();
    navigator.geolocation.getCurrentPosition((p) => { lat.current!.value = p.coords.latitude.toFixed(6); lng.current!.value = p.coords.longitude.toFixed(6); go(); }, () => { lat.current!.value = ' '; go(); }, { timeout: 6000, maximumAge: 60000 });
  };
  return (
    <form ref={form} action={run} onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="action" value={mode} />
      <input ref={lat} type="hidden" name="lat" defaultValue="" /><input ref={lng} type="hidden" name="lng" defaultValue="" />
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`min-h-12 rounded-md px-5 text-sm font-semibold disabled:opacity-60 ${mode === 'in' ? 'bg-primary text-primary-foreground' : 'border border-border bg-background text-foreground'}`}>{pending ? 'Saving' : label ?? (mode === 'in' ? 'Clock in' : 'Clock out')}</button>
      {state.ok ? <Said text={state.message} at={state} className="text-sm text-emerald-800" /> : state.message && <p role="alert" className="text-sm text-red-800">{state.message}</p>}
    </form>
  );
}
