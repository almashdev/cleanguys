import Link from 'next/link';
import type { Account } from '@/features/client/labels';
import { Empty, PageTitle } from '@/features/staff/ui';
import { dateTo } from '@/lib/clock';
import { server } from '@/lib/db';
import { clientEmail } from '@/server/client';

// From CarmaCars /account/notifications: everything we sent about your requests and jobs, newest first, so a missed email
// is never lost. The list is the same record the emails come from (app.client_updates).
export default async function Notifications() {
  const email = (await clientEmail())!;
  const a = await server<Account>('client_account', { email });
  return (
    <>
      <PageTitle title="Updates" sub="What we sent you about your quotes, visits and invoices, newest first." />
      <p className="mb-6 text-sm text-slate-900">Emails always come. To get urgent texts too, turn them on in <Link href="/account/settings" className="text-teal-800 underline">Settings</Link>.</p>
      {a.updates.length === 0 ? <Empty>Nothing yet. Updates show here after you ask for a quote.</Empty> : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-5 py-2" data-testid="account-updates">
          {a.updates.map((u, i) => <li key={i} className="py-3 text-sm text-slate-900"><span className="text-slate-700">{dateTo(u.at)}</span><br />{u.label}{u.number ? `, ${u.number}` : ''}</li>)}
        </ul>
      )}
    </>
  );
}
