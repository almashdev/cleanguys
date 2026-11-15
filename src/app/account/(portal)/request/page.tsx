import JobRequestForm from '@/components/customer/job-request-form';
import type { Account } from '@/features/client/labels';
import { server } from '@/lib/db';
import { clientEmail } from '@/server/client';

export default async function RequestJobPage() {
  const email = (await clientEmail())!;
  const a = await server<Account>('client_account', { email });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Ask for a quote</h1>
      <JobRequestForm userEmail={email} customer={a.customer ? { name: a.customer.name, address: a.customer.address, city: a.customer.city } : null} />
    </div>
  );
}
