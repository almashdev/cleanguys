import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import type { Account } from '@/features/client/labels';
import { server } from '@/lib/db';
import { deleteAccount, saveProfile } from '@/server/actions/client';
import { clientEmail } from '@/server/client';

export default async function Settings() {
  const email = (await clientEmail())!;
  const a = await server<Account>('client_account', { email });
  const c = a.customer;
  return (
    <div className="max-w-md space-y-8">
      <h1 className="text-xl font-semibold">Settings</h1>
      <section className="rounded-xl border bg-white p-4" aria-labelledby="me"><h2 id="me" className="mb-3 text-sm font-semibold">Your details</h2>
        <p className="mb-3 text-sm text-gray-700">Signed in as {email}.</p>
        <ClientForm action={saveProfile} label="Save">
          <label className={labelCls}>Name<input name="name" defaultValue={c?.name ?? ''} maxLength={120} autoComplete="name" className={field} /></label>
          <label className={labelCls}>Mobile phone<input name="phone" type="tel" defaultValue={c?.phone ?? ''} autoComplete="tel" className={field} /></label>
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="texts_on" defaultChecked={c?.texts_on ?? true} role="switch" className="switch" /><span><span className="font-semibold">Text me when it is urgent</span><br />A card that did not go through, your crew on the way, your job done. Emails always come.</span></label>
          <label className={labelCls}>Address<input name="address" defaultValue={c?.address ?? ''} maxLength={200} autoComplete="street-address" className={field} /></label>
          <label className={labelCls}>City<input name="city" defaultValue={c?.city ?? ''} maxLength={80} autoComplete="address-level2" className={field} /></label>
        </ClientForm>
      </section>
      <section className="rounded-xl border bg-white p-4" aria-labelledby="del"><h2 id="del" className="mb-3 text-sm font-semibold">Delete my account</h2>
        <p className="mb-3 text-sm text-gray-700">Your name, phone and address are removed and your sign-in is closed. Records of paid work stay for tax law, with your email only. You cannot delete while a job is booked or an invoice is open.</p>
        <ClientForm action={deleteAccount} label="Delete my account" tone="quiet"><label className={labelCls}>Type DELETE to confirm<input name="confirm" autoComplete="off" className={field} /></label></ClientForm>
      </section>
    </div>
  );
}
