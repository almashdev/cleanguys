import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmailLinkForm } from '@/features/client/EmailLinkForm';
import { linkNotice, wantedPage } from '@/features/client/sign-in';
import { FLEET_COPY } from '@/features/site-pages/fleet';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { crewOf } from '@/server/legacy-portal';

export const metadata: Metadata = pageMeta(SITE, { title: 'Crew sign-in', description: 'Sign in to the CleanGuys crew portal with the email address on your company account. We email you a one-use link.', path: '/fleet/login', noindex: true });

export default async function FleetLoginPage({ searchParams }: { searchParams: Promise<{ link?: string; next?: string }> }) {
  const q = await searchParams, next = wantedPage(q.next);
  if (await crewOf()) redirect(next ?? '/fleet');
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Crew sign-in</h1>
      <p className="mb-6 mt-4 text-foreground">{FLEET_COPY.signInBlurb}</p>
      <EmailLinkForm notice={linkNotice(q.link)} next={next} />
      <div className="mt-8 rounded-md border border-border p-4">
        <p className="text-sm text-foreground">The new subcontractor portal also has job offers, your calendar and your papers.</p>
        <p className="mt-2"><Link href="/subcontractor/sign-in" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-800 underline">Go to the subcontractor portal</Link></p>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">Not working with us yet? <Link href="/become-a-subcontractor" className="text-teal-800 underline">Apply to join</Link>.</p>
    </section>
  );
}
