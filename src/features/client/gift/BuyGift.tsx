'use client';
import { useState } from 'react';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { buyGift } from '@/server/actions/client-more';

/** Buy a gift card: the amount, who it is for, and the day it is emailed. Paid on the next page. */
export function BuyGift({ choices, min, max, today, last }: { choices: number[]; min: string; max: string; today: string; last: string }) {
  const [amount, setAmount] = useState(String(choices[0] ?? 'other'));
  return (
    <ClientForm action={buyGift} label="Continue to payment" testId="buy-gift">
      <div className="hidden" aria-hidden="true"><label>Company website<input name="company_website" tabIndex={-1} autoComplete="off" /></label></div>
      <fieldset><legend className={labelCls}>Amount</legend>
        <div className="mt-2 flex flex-wrap gap-2">{[...choices.map(String), 'other'].map((c) => (
          <label key={c} className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md border px-4 font-semibold ${amount === c ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background text-foreground'}`}>
            <input type="radio" name="amount" value={c} checked={amount === c} onChange={() => setAmount(c)} className="h-5 w-5 accent-[var(--primary)]" />{c === 'other' ? 'Other' : `$${c}`}</label>))}</div>
      </fieldset>
      {amount === 'other' ? <label className={labelCls}>Your amount, {min} to {max}<input name="other_amount" inputMode="decimal" maxLength={12} required className={field} /></label> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelCls}>Their name<input name="to_name" maxLength={120} className={field} /></label>
        <label className={labelCls}>Their email<input name="to_email" type="email" required maxLength={200} className={field} /></label>
      </div>
      <label className={labelCls}>A message for them (optional)<textarea name="message" rows={3} maxLength={300} className={`${field} py-2`} /></label>
      <label className={labelCls}>Day to email it (empty: today)<input name="send_on" type="date" min={today} max={last} className={field} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelCls}>Your name<input name="buyer_name" required maxLength={120} autoComplete="name" className={field} /></label>
        <label className={labelCls}>Your email, for the receipt<input name="buyer_email" type="email" required maxLength={200} autoComplete="email" className={field} /></label>
      </div>
    </ClientForm>
  );
}
