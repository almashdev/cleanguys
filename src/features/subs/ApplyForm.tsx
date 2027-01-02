'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { useEffect, useRef, useState } from 'react';
import { applySub, referralPrefill } from '@/server/actions/sub';
import { Turnstile } from '@/features/forms/Turnstile';

// The public application: the company, the person, what it does and where. What was typed stays on a refusal.
export function ApplyForm({ services, areas }: { services: Array<{ slug: string; name: string }>; areas: Array<{ slug: string; name: string }> }) {
  // a referral from Sales (?from=<token>) fills in what we already know; the listing's tracked link is passed along
  const box = useRef<HTMLDivElement>(null);
  const [track, setTrack] = useState({ from: '', utm: '{}', referrer: '' });
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const utm: Record<string, string> = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) { const v = q.get(k); if (v) utm[k] = v.slice(0, 80); }
    const from = q.get('from') ?? '';
    const t = window.setTimeout(() => setTrack({ from, utm: JSON.stringify(utm), referrer: document.referrer.slice(0, 300) }), 0);
    if (/^[0-9a-f-]{36}$/.test(from)) void referralPrefill(from).then((r) => {
      if (!r || !box.current) return;
      for (const [k, v] of Object.entries({ company: r.company, contact: r.contact, email: r.email, phone: r.phone })) { const el = box.current.querySelector<HTMLInputElement>(`input[name="${k}"]`); if (el && !el.value && v) el.value = v; }
      for (const [k, v] of [['services', r.service], ['areas', r.area]] as const) { const el = v ? box.current.querySelector<HTMLInputElement>(`input[name="${k}"][value="${v}"]`) : null; if (el) el.checked = true; }
    }).catch(() => undefined);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <ClientForm action={applySub} label="Send my application" testId="sub-apply" hidden={track}>
      <div ref={box} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelCls}>Company name<input name="company" required maxLength={120} autoComplete="organization" className={field} /></label>
        <label className={labelCls}>Your name<input name="contact" required maxLength={120} autoComplete="name" className={field} /></label>
        <label className={labelCls}>Email<input id="sa-email" name="email" type="email" required autoComplete="email" className={field} /></label>
        <AppleRelayNote inputId="sa-email" className="text-sm" />
        <label className={labelCls}>Phone<input name="phone" type="tel" required autoComplete="tel" className={field} /></label>
        <label className={labelCls}>Years in business<input name="years" inputMode="numeric" maxLength={2} className={field} /></label>
        <label className={labelCls}>People on your crew<input name="crew_size" inputMode="numeric" maxLength={3} className={field} /></label>
      </div>
      <fieldset><legend className={labelCls}>Services you do</legend>
        <div className="mt-2 grid gap-1 sm:grid-cols-3">{services.map((s) => <label key={s.slug} className="flex min-h-11 items-center gap-2 text-base text-foreground"><input type="checkbox" name="services" value={s.slug} className="h-5 w-5" />{s.name}</label>)}</div></fieldset>
      <fieldset><legend className={labelCls}>Areas you work in</legend>
        <div className="mt-2 grid gap-1 sm:grid-cols-3">{areas.map((a) => <label key={a.slug} className="flex min-h-11 items-center gap-2 text-base text-foreground"><input type="checkbox" name="areas" value={a.slug} className="h-5 w-5" />{a.name}</label>)}</div></fieldset>
      <label className={labelCls}>Tell us about your company (optional)<textarea name="about" maxLength={1000} rows={4} className={`${field} py-2`} /></label>
      <div aria-hidden="true" className="hidden"><label>Website<input name="company_website" tabIndex={-1} autoComplete="off" /></label></div>
      <Turnstile action="sub_apply" />
      </div>
    </ClientForm>
  );
}
