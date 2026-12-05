import Link from 'next/link';
import { dateTo } from '@/lib/clock';
import { server } from '@/lib/db';
import { clientEmail } from '@/server/client';
import { card } from '@/features/client/labels';
import type { Account } from '@/features/client/labels';

// From CarmaCars /account/notifications: everything we sent about your requests and jobs, newest first, so a missed email
// is never lost. The list is the same record the emails come from (app.client_updates).
export default async function Notifications() {
  const email = (await clientEmail())!;
  const a = await server<Account>('client_account', { email });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Updates</h1>
      <p className="text-sm text-gray-700">What we sent you about your quotes, jobs and invoices. Emails always come. To get urgent texts too, turn them on in <Link href="/account/settings" className="underline">Settings</Link>.</p>
      {a.updates.length === 0 ? <p className={card}>Nothing yet. Updates appear here when you ask for a quote.</p> : (
        <ul className={`${card} divide-y`} data-testid="account-updates">
          {a.updates.map((u, i) => <li key={i} className="py-2 text-sm"><span className="text-gray-600">{dateTo(u.at)}</span> {u.label}{u.number ? ` · ${u.number}` : ''}</li>)}
        </ul>
      )}
    </div>
  );
}
