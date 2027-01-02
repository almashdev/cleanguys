import { redirect } from 'next/navigation';
import { endView, viewNow } from '@/server/view-as';

// Ends an Admin's look at an account and goes back to where it was opened. It changes nothing else, so a plain link is enough.
export const dynamic = 'force-dynamic';
export async function GET() {
  const over = (await viewNow()) === 'ended', v = await endView();
  redirect(v?.kind === 'crew' ? `/staff/subcontractors/${v.id}` : over ? '/admin/customers?look=ended' : '/admin/customers');
}
