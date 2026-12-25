import Link from 'next/link';
import { partnerHost } from '@/server/partner';

// A missing address answers 404 with a way forward (on a partner site: its own home and quote form, nothing else).
export default async function NotFound() {
  const partner = Boolean(await partnerHost());
  return (
    <section className="mx-auto max-w-3xl px-4 pt-40 pb-24 text-center">
      <h1 className="font-heading text-4xl font-bold text-foreground md:text-5xl">This page is not here</h1>
      <p className="mt-6 text-xl text-muted-foreground">The address may have changed. These will get you where you were going.</p>
      <ul className="mt-8 flex flex-wrap justify-center gap-4 text-lg">
        {partner ? <><li><Link className="inline-flex min-h-11 items-center text-primary underline" href="/">Home page</Link></li><li><Link className="inline-flex min-h-11 items-center text-primary underline" href="/quote">Get a free quote</Link></li></> : <>
          <li><Link className="inline-flex min-h-11 items-center text-primary underline" href="/services">Exterior property services</Link></li>
          <li><Link className="inline-flex min-h-11 items-center text-primary underline" href="/quote">Get a free estimate</Link></li>
          <li><Link className="inline-flex min-h-11 items-center text-primary underline" href="/contact">Contact CleanGuys</Link></li></>}
      </ul>
    </section>
  );
}
