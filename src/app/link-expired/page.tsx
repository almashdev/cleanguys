import type { Metadata } from 'next';
import Link from 'next/link';

// A private page: no canonical, kept out of search and the sitemap.
export const metadata: Metadata = { title: { absolute: 'This link has expired | CleanGuys' }, robots: { index: false, follow: false } };

export default function LinkExpired() {
  return (
    <section className="bg-background pt-32 pb-16 md:pt-40">
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
        <h1 className="font-heading text-4xl font-bold text-foreground sm:text-5xl">This link has expired</h1>
        <p className="mt-6 text-xl text-muted-foreground">For your safety, links in our emails work for a limited time. Nothing is wrong with your account or your job.</p>
        <ul className="mt-8 space-y-3 text-lg">
          <li>Have an account? <Link href="/sign-in" className="text-primary underline">Sign in</Link> and everything is there.</li>
          <li>Waiting on a quote? <Link href="/contact" className="text-primary underline">Tell us</Link> and we will send a fresh link.</li>
          <li>New here? <Link href="/quote" className="text-primary underline">Ask for a free estimate</Link>.</li>
        </ul>
      </div>
    </section>
  );
}
