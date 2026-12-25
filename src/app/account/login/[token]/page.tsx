import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { signInFor, wantedPage } from '@/features/client/sign-in';
import { ActionForm } from '@/features/staff/ActionForm';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { finishClientLink } from '@/server/actions/client-login';
import { clientUser } from '@/server/client';

export const metadata: Metadata = pageMeta(SITE, { title: 'Finish signing in', description: 'Finish signing in to your CleanGuys account with the link from your email. The link works once, for 15 minutes.', path: '/account/login', noindex: true });

// The link from the email: one button, so a mail scanner that opens the link never uses it up.
export default async function ClientSignInLink({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ next?: string }> }) {
  const { token } = await params, next = wantedPage((await searchParams).next);
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token)) notFound();
  const user = await clientUser(), hidden: Record<string, string> = next ? { token, next } : { token };
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Sign in to CleanGuys</h1>
      <p className="mt-4 text-foreground">Tap the button to finish signing in on this device.</p>
      <div className="mt-6"><ActionForm action={finishClientLink} label="Sign in" hidden={hidden} /></div>
      <p className="mt-8 text-sm text-muted-foreground">The link did not work? <Link href={next ? signInFor(next) : '/account/login'} className="text-teal-800 underline">Get a new sign-in link</Link>.</p>
      {user ? <p className="mt-2 text-sm text-muted-foreground">You are signed in on this device as <strong className="break-all">{user.email}</strong>. <Link href={next ?? '/account'} className="text-teal-800 underline">Open your account</Link>.</p> : null}
    </section>
  );
}
