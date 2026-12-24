import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmailLinkForm } from '@/features/client/EmailLinkForm';
import { linkNotice } from '@/features/client/sign-in';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { clientUser } from '@/server/client';

export const metadata: Metadata = pageMeta(SITE, { title: 'Sign in to your account', description: 'Sign in to your CleanGuys account to see your visits, quotes, invoices and documents. We email you a one-use link.', path: '/account/login', noindex: true });

export default async function AccountLoginPage({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  if (await clientUser()) redirect('/account');
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Sign in to your account</h1>
      <p className="mb-6 mt-4 text-foreground">See your next visit, your quotes and your invoices. Use the email address you gave us. There is no password.</p>
      <EmailLinkForm notice={linkNotice((await searchParams).link)} />
      <p className="mt-8 text-sm text-muted-foreground">New here? <Link href="/quote" className="text-teal-800 underline">Get a free quote</Link> and your account is ready with it.</p>
      <p className="mt-2 text-sm text-muted-foreground">Do you work with us? <Link href="/subcontractor/sign-in" className="text-teal-800 underline">Crews sign in here</Link>.</p>
    </section>
  );
}
