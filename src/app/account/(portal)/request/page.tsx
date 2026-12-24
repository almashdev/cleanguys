import JobRequestForm from '@/components/customer/job-request-form';
import type { Account } from '@/features/client/labels';
import { PageTitle } from '@/features/staff/ui';
import { server } from '@/lib/db';
import { clientEmail } from '@/server/client';
import { catalogue } from '@/server/facts';

export default async function RequestJobPage() {
  const email = (await clientEmail())!;
  const [a, c] = await Promise.all([server<Account>('client_account', { email }), catalogue()]);
  return (
    <>
      <PageTitle title="Ask for a quote" sub="Tell us what you need. We send the price by email within one business day." />
      <JobRequestForm services={c.services.map((s) => ({ slug: s.slug, name: s.name }))} address={a.customer?.address ?? ''} city={a.customer?.city ?? ''} today={new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })} />
    </>
  );
}
