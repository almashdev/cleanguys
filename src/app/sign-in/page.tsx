import type { Metadata } from 'next';
import Link from 'next/link';
import { pageMeta, safeNextPath } from '@/lib/meta';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMeta(SITE, { title: 'Sign in to CleanGuys', description: 'Sign in for CleanGuys staff, clients and crews. Staff sign in through Almash with two-step sign-in.', path: '/sign-in', noindex: true });

const PROBLEMS: Record<string, string> = {
  state: 'That sign-in took too long. Start again.',
  hub: 'The sign-in service did not answer. Try again in a moment.',
  'second-step': 'Staff sign-in needs your second step. Turn it on in Almash, then sign in again.',
  role: 'Your Almash account has no CleanGuys role yet. Ask an Admin to add you.',
  token: 'That sign-in could not be confirmed. Start again.'
};

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next, '/staff');
  const problem = sp.problem ? PROBLEMS[sp.problem] ?? PROBLEMS.token : null;
  return (
    <section className="mx-auto max-w-md px-4 pb-16 pt-32">
      <h1 className="font-heading text-3xl font-bold text-foreground">Sign in</h1>
      {problem ? <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">{problem}</p> : null}
      <div className="mt-8 space-y-4">
        <a href={`/sso/start?next=${encodeURIComponent(next)}`} className="block rounded-md bg-primary px-4 py-3 text-center font-semibold text-primary-foreground">Staff: sign in with Almash</a>
        <Link href="/account/login" className="block rounded-md border border-border px-4 py-3 text-center font-semibold text-foreground">Clients: sign in to your account</Link>
        <Link href="/subcontractor/sign-in" className="block rounded-md border border-border px-4 py-3 text-center font-semibold text-foreground">Subcontractors: sign in to the subcontractor portal</Link>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">Staff sign in with their Almash account and a second step. Clients and subcontractors use the email on their CleanGuys account.</p>
    </section>
  );
}
