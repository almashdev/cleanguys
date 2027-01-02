'use client';
import { startTransition, useActionState } from 'react';
import { KeepForm } from '@almash/kit/forms/keep';
import { AddressInput } from '@/features/forms/AddressInput';
import { field, labelCls } from '@/features/client/fields';
import { askQuote } from '@/server/actions/client';

// The signed-in quote request: the client's name, phone and email are known, so it asks only for the work and the place.
export default function JobRequestForm({ services, address, city, today }: { services: Array<{ slug: string; name: string }>; address: string; city: string; today: string }) {
  const [state, run, pending] = useActionState(askQuote, { ok: true, message: '' });
  return (
    // submitted by hand so a refusal keeps what was typed
    <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
      <KeepForm name="job-request" />
      <label className={labelCls}>Service<select name="service" required defaultValue="" className={field}><option value="" disabled>Choose a service</option>{services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
      <label className={labelCls}>Address<AddressInput label="Address" required maxLength={200} defaultValue={address} className={field} /></label>
      <label className={labelCls}>City<input name="city" maxLength={80} defaultValue={city} autoComplete="address-level2" className={field} /></label>
      <label className={labelCls}>The date you prefer (optional)<input name="preferred_date" type="date" min={today} className={field} /></label>
      <label className={labelCls}>What should we know? (optional)<textarea name="notes" rows={4} maxLength={2000} data-guide="client-request-notes" className={`${field} py-2`} /></label>
      {!state.ok && state.message ? <p role="alert" className="text-sm font-semibold text-red-800">{state.message}</p> : null}
      <button type="submit" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} data-guide="client-request-send" className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60">{pending ? 'Sending' : 'Send my request'}</button>
    </form>
  );
}
