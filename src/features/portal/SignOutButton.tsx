'use client';
import { useRouter } from 'next/navigation';
import { forget } from '@/features/uploads/boxes';
import { createBrowserClient } from '@/lib/supabase/client';

export const signOutClass = 'min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100';
/** Ends an email sign-in on this browser (clients and the older crew portal). The person's phone app stays signed in. Photos
 *  still waiting on this device go first, so the next person never finds them. */
export function SignOutButton({ to, side }: { to: string; side: 'client' | 'fleet' }) {
  const router = useRouter();
  return <button type="button" className={signOutClass} onClick={async () => { await (side === 'client' ? forget('client', 'request') : forget(side)); await createBrowserClient().auth.signOut({ scope: 'local' }); router.push(to); router.refresh(); }}>Sign out</button>;
}
