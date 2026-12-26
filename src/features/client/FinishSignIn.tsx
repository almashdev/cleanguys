'use client';
import { useSyncExternalStore } from 'react';
import { ActionForm } from '@/features/staff/ActionForm';
import { finishClientLink } from '@/server/actions/client-login';

const onHash = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); };
/** The button of the emailed link. The one-use token is after the # of the address, which a browser never sends: it stays out of the
 *  server's logs and error reports, and only the button's own post carries it. */
export function FinishSignIn({ next }: { next: string | null }) {
  const token = useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => null);
  if (token !== null && !/^[A-Za-z0-9_-]{30,64}$/.test(token)) return <p role="alert" className="text-base text-red-800">This link is not complete. Open it from the email again, or get a new one.</p>;
  return <ActionForm action={finishClientLink} label="Sign in" hidden={{ token: token ?? '', ...(next ? { next } : {}) }} />;
}
