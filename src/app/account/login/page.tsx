import type { Metadata } from 'next';
import { customerSignInNotice } from '@almash/kit/customer-login';
import { AlmashSignInButton } from '@almash/kit/customer-login/button';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmailLinkForm } from '@/features/client/EmailLinkForm';
import { linkNotice, wantedPage } from '@/features/client/sign-in';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { clientUser } from '@/server/client';

export const metadata: Metadata = pageMeta(SITE, { title: 'Sign in to your account', description: 'Sign in to your CleanGuys account to see your visits, quotes, invoices and documents. We email you a one-use link.', path: '/account/login', noindex: true });

export default async function AccountLoginPage({ searchParams }: { searchParams: Promise<{ link?: string; next?: string; almash?: string }> }) {
  const q = await searchParams, next = wantedPage(q.next), almash = customerSignInNotice(q.almash);
  if (await clientUser()) redirect(next ?? '/account');
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Sign in to your account</h1>
      <p className="mb-6 mt-4 text-foreground">See your next visit, your quotes and your invoices. Use the email address you gave us. There is no password.</p>
      {almash ? <p role="status" className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-testid="almash-notice">{almash}</p> : null}
      <EmailLinkForm notice={linkNotice(q.link)} next={next} />
      <div className="my-5 flex items-center gap-3 text-sm text-muted-foreground" aria-hidden="true"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
      <AlmashSignInButton next={next} className="inline-flex min-h-12 w-full items-center justify-center rounded-md border border-border px-6 text-center text-base font-semibold text-foreground hover:bg-secondary" />
      <p className="mt-2 text-sm text-muted-foreground">One login for every Almash business. CleanGuys gets your email address only.</p>
      <p className="mt-8 text-sm text-muted-foreground">New here? <Link href="/quote" className="text-teal-800 underline">Get a free quote</Link> and your account is ready with it.</p>
      <p className="mt-2 text-sm text-muted-foreground">Do you work with us? <Link href="/subcontractor/sign-in" className="text-teal-800 underline">Crews sign in here</Link>.</p>
    </section>
  );
}
