import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/features/staff/ActionForm';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { finishSubLink } from '@/server/actions/sub';

export const metadata: Metadata = pageMeta(SITE, { title: 'Finish signing in', description: 'Finish signing in to the CleanGuys subcontractor portal with the link from your email. The link works once.', path: '/subcontractor/sign-in', noindex: true });

// The link from the email: one button, so a mail scanner that opens the link never uses it up.
export default async function SubSignInLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{30,64}$/.test(token)) notFound();
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Sign in to your portal</h1>
      <p className="mt-4 text-foreground">Tap the button to finish signing in on this device.</p>
      <div className="mt-6"><ActionForm action={finishSubLink} label="Sign in" hidden={{ token }} /></div>
    </section>
  );
}
