import { redirect } from 'next/navigation';
import { connectRefresh } from '@almash/kit/payments';
import { payDb, payments } from '@/integrations/payments';
import { server } from '@/lib/db';
import { subSession } from '@/server/sub';

// Back from the payment provider's set-up pages: the account is read from the provider (the return link itself is
// never trusted) and kept; the onboarding steps are checked again by the database.
export async function GET() {
  const session = await subSession();
  if (!session) redirect('/subcontractor/sign-in');
  try {
    const b = await server<{ party: { id: string }; account_id: string | null }>('sub_payout_party', { session });
    if (b.account_id) await connectRefresh(payments().adapter, payDb, b.account_id, b.party.id);
  } catch { /* the onboarding page shows what is still needed */ }
  redirect('/subcontractor/onboarding');
}
