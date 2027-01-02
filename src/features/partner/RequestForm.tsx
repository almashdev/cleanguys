'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { partnerRequest } from '@/server/actions/partner';
import { AddressInput } from '@/features/forms/AddressInput';
import { Turnstile } from '@/features/forms/Turnstile';

export function RequestForm({ services, chosen }: { services: Array<{ slug: string; name: string }>; chosen?: string }) {
  return (
    <ClientForm action={partnerRequest} label="Send my request" testId="wl-request" keep="partner-request">
      <label className={labelCls}>Service<select name="service" required defaultValue={chosen ?? ''} className={field}><option value="">Choose a service</option>{services.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelCls}>Your name<input name="name" required maxLength={120} autoComplete="name" className={field} /></label>
        <label className={labelCls}>Email<input id="pr-email" name="email" type="email" required autoComplete="email" className={field} /></label>
        <AppleRelayNote inputId="pr-email" className="text-sm" />
        <label className={labelCls}>Phone (optional)<input name="phone" type="tel" autoComplete="tel" className={field} /></label>
        <label className={labelCls}>Preferred date (optional)<input name="preferred_date" type="date" className={field} /></label>
        <label className={`${labelCls} sm:col-span-2`}>Property address<AddressInput label="Property address" required maxLength={200} className={field} /></label>
        <label className={labelCls}>City<input name="city" maxLength={80} autoComplete="address-level2" className={field} /></label>
        <label className={labelCls}>Postal code<input name="postal" maxLength={10} autoComplete="postal-code" className={field} /></label>
      </div>
      <label className={labelCls}>Anything we should know (optional)<textarea name="notes" maxLength={2000} rows={4} className={`${field} py-2`} /></label>
      <div aria-hidden="true" className="hidden"><label>Website<input name="company_website" tabIndex={-1} autoComplete="off" /></label></div>
      <Turnstile action="partner_request" />
    </ClientForm>
  );
}
