import type { Metadata } from 'next';
import { ContactForm } from '@/features/forms/ContactForm';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { CONTACT } from '@/features/site-pages/copy';
import { facts, phoneDisplay } from '@/server/facts';

export const metadata: Metadata = pageMeta(SITE, PAGES.contact);

export default async function Contact() {
  const f = await facts();
  return (
    <PageShell title={CONTACT.title} intro={CONTACT.intro} trail={[['Contact']]} path="/contact">
      <div className="grid gap-12 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <h2 className="font-heading text-2xl font-bold text-foreground">{CONTACT.reach}</h2>
          <ul className="mt-4 space-y-1 text-lg">
            <li>Phone and text: <a className="inline-flex min-h-11 items-center font-semibold text-primary underline" href={`tel:${f.support_phone}`}>{phoneDisplay(f.support_phone)}</a></li>
            <li>Email: <a className="inline-flex min-h-11 items-center font-semibold text-primary underline" href={`mailto:${f.support_email}`}>{f.support_email}</a></li>
            <li>Hours: {f.hours_line}</li>
          </ul>
          <p className="mt-6 text-lg text-muted-foreground">Want a price? The <a className="inline-flex min-h-11 items-center text-primary underline" href="/quote">quote request form</a> gets you an estimate fastest.</p>
        </div>
        <div className="lg:col-span-3">
          <h2 className="font-heading text-2xl font-bold text-foreground">{CONTACT.send}</h2>
          <div className="mt-4"><ContactForm /></div>
        </div>
      </div>
    </PageShell>
  );
}
