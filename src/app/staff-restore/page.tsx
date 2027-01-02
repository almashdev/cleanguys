import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { SignOutForm } from '@/features/uploads/Tray';
import { server } from '@/lib/db';
import { askRestore } from '@/server/actions/staff';
import { readSession } from '@/server/session';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your access | CleanGuys', robots: { index: false, follow: false } };

// The only page a suspended staff member can open: why the access stopped and one button to ask for it back.
export default async function StaffRestore() {
  const me = await readSession();
  if (!me) redirect('/sign-in?next=/staff');
  const st = await server<{ suspended: boolean; reason?: string | null; requested_at?: string | null }>('staff_restore_request', { staff_id: me.id });
  if (!st.suspended) redirect('/staff');
  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-32">
      <h1 className="text-3xl font-bold text-foreground">You no longer have access</h1>
      <p className="mt-4 text-lg text-muted-foreground">{st.reason ?? 'Your access to the staff portal is suspended'}. Nothing of your work is lost.</p>
      <p className="mt-2 text-lg text-muted-foreground">{st.requested_at ? 'You asked for your access back. An Admin was told and restores it.' : 'Ask for it back and an Admin restores it.'}</p>
      <div className="mt-6" data-testid="restore"><ActionForm action={askRestore} label={st.requested_at ? 'Ask again' : 'Ask for my access back'} /></div>
      <SignOutForm side="staff" action="/sso/logout" className="mt-6"><button type="submit" className="min-h-11 rounded-md border border-border bg-background px-4 text-sm font-semibold text-foreground">Sign out</button></SignOutForm>
    </div>
  );
}
