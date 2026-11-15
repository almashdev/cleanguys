import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { sendSubLink } from '@/server/actions/sub';

export const metadata: Metadata = pageMeta(SITE, { title: 'Subcontractor sign-in', description: 'Sign in to the CleanGuys subcontractor portal with the email address on your company account. We email you a one-use link.', path: '/subcontractor/sign-in', noindex: true });

// No password: the company's own email gets a one-use link that works for 15 minutes.
export default async function SubSignIn({ searchParams }: { searchParams: Promise<{ ended?: string }> }) {
  const sp = await searchParams;
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Subcontractor sign-in</h1>
      {sp.ended ? <p role="status" className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Your sign-in has ended. Ask for a new link below.</p> : null}
      <p className="mt-4 text-foreground">Enter the email address on your company account. We send you a link that signs you in.</p>
      <div className="mt-6">
        <ActionForm action={sendSubLink} label="Email me a sign-in link">
          <label className="w-full text-sm font-semibold text-foreground">Email address<input name="email" type="email" required autoComplete="email" className="mt-1 block min-h-12 w-full rounded-md border border-border bg-background px-3 text-base" /></label>
        </ActionForm>
      </div>
      <p className="mt-8 text-sm text-muted-foreground">Not working with us yet? <Link href="/become-a-subcontractor" className="text-primary underline">Apply to become a subcontractor</Link>.</p>
    </section>
  );
}
