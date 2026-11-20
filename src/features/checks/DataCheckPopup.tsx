'use client';
import { useState } from 'react';

// The data check pop-up (release 48 port): names exactly what looks wrong on a record and how to fix it. A blocking
// issue cannot be put off; a warning can be closed for now (the form beside it answers "later" or "it is correct").
export interface Issue { key: string; severity: string; label: string; message: string; fix: string }
export function DataCheckPopup({ issues, who, children }: { issues: Issue[]; who: string; children?: React.ReactNode }) {
  const blocking = issues.some((i) => i.severity === 'blocking');
  const [open, setOpen] = useState(true);
  if (!issues.length) return null;
  if (!open) return <p className="mb-4"><button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-md border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-900">{issues.length} {issues.length === 1 ? 'detail' : 'details'} to check on {who}</button></p>;
  return (
    <div role="alertdialog" aria-modal="false" aria-labelledby="dc-title" data-testid="data-check" className="mb-6 rounded-xl border-2 border-amber-400 bg-amber-50 p-5 text-slate-900 shadow-lg">
      <h2 id="dc-title" className="text-base font-bold">{blocking ? 'Fix before going on' : 'Please check'}: {who}</h2>
      <ul className="mt-3 space-y-3 text-sm">{issues.map((i) => (
        <li key={i.key}><p className="font-semibold">{i.severity === 'blocking' ? 'Must fix: ' : ''}{i.message}</p><p className="text-slate-700">{i.fix}</p></li>))}</ul>
      {children ? <div className="mt-4 space-y-3">{children}</div> : null}
      {!blocking ? <button type="button" onClick={() => setOpen(false)} className="mt-4 min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold">Close for now</button> : null}
    </div>
  );
}
