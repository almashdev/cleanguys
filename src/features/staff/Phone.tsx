'use client';
import { useState } from 'react';
import { ActionForm } from '@/features/staff/ActionForm';
import { callLead, showNumber } from '@/server/actions/staff';
import { covered, phoneText } from '@/lib/phone';

const quiet = 'inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900';

/** A phone number on a staff page. Covered: one press shows it (the audit log keeps the press), another calls it on the shared line
 *  without showing it. `n` is which number of the record: a job has the client's and the one of the person who lets the crew in. */
export function Phone({ value, kind, id, n = 0, none = 'Not given', link = false }: { value: string | null | undefined; kind: 'lead' | 'quote' | 'job' | 'crew' | 'client' | 'partner' | 'chat' | 'text' | 'crew_lead' | 'meeting'; id: string; n?: number; none?: string; link?: boolean }) {
  const [shown, setShown] = useState<string | null>(null), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  if (!value) return <>{none}</>;
  if (!covered(value)) return link ? <a href={`tel:${value}`} className="whitespace-nowrap underline">{phoneText(value)}</a> : <>{phoneText(value)}</>;
  async function show() {
    setBusy(true); setSaid('');
    const r = await showNumber(kind, id).catch(() => ({ ok: false as const, message: 'That did not work. Try again.' }));
    setBusy(false);
    if (r.ok) setShown(r.numbers[n]?.phone ?? r.numbers[0]?.phone ?? null); else setSaid(r.message);
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2" data-testid="phone-covered">
      <span className="whitespace-nowrap font-semibold" aria-live="polite">{shown ? phoneText(shown) : <><span aria-hidden="true">{value}</span><span className="sr-only">{/\d/.test(value) ? `Phone number covered, ends in ${value.slice(-4)}` : 'Phone number covered'}</span></>}</span>
      {!shown && /\d/.test(value) ? <button type="button" className={quiet} disabled={busy} onClick={show}>{busy ? 'One moment' : 'Show number'}</button> : null}
      <ActionForm action={callLead} label="Call" tone="quiet" hidden={{ kind, id, n: String(n) }} />
      {said ? <span role="alert" className="text-sm text-red-800">{said}</span> : null}
    </span>);
}
