'use client';
import type { FormChoice } from '@/server/actions/staff';

/** What is free instead of what was asked, one tap each (a taken day or time in a schedule form). */
export function Choices({ title, hint, list, onPick }: { title: string; hint?: string; list: FormChoice[]; onPick: (set: Record<string, string>) => void }) {
  return (
    <fieldset className="w-full rounded-md border border-border bg-background p-3" data-testid="free-instead">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-2">{list.map((c) => <button key={c.label} type="button" onClick={() => onPick(c.set)} className="min-h-11 rounded-md border border-border bg-background px-4 text-left text-sm font-semibold text-foreground">{c.label}</button>)}</div>
      {hint ? <p className="mt-2 text-xs text-slate-700">{hint}</p> : null}
    </fieldset>
  );
}
