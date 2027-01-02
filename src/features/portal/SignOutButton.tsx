'use client';
import { forget } from '@/features/uploads/boxes';
import { forgetChat } from '@/features/chat/forget';
import { signOutClient } from '@/server/actions/client-login';

export const signOutClass = 'min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100';
/** Ends an email sign-in on this browser (clients and the older crew portal). The person's phone app stays signed in. Photos
 *  still waiting on this device go first, so the next person never finds them, and so does the live chat. */
export function SignOutButton({ to, side }: { to: '/account/login' | '/fleet/login'; side: 'client' | 'fleet' }) {
  return <button type="button" className={signOutClass} onClick={async () => { forgetChat(); await (side === 'client' ? forget('client', 'request') : forget(side)); await signOutClient(to); }}>Sign out</button>;
}
