import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LookBanner } from '@/features/view-as/Banner';
import { PageShell } from '@/components/page-shell';
import { ClientForm } from '@/features/client/ClientForm';
import { TipChoices } from '@/features/client/TipChoices';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { dollars, longDay } from '@/lib/money';
import { tipJob } from '@/server/actions/client';
import { brandName, pageBrand, privateSeo } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const name = await brandName();
  return pageMeta(await privateSeo(), { title: `Tip your ${name} crew`, description: `Thank the crew who did your job with a tip. Every cent of the crew's share goes to them. This page is private to the link in your email.`, path: '/tip', noindex: true });
}
interface Tip { job_number: string; service: string; date: string | null; done: boolean; crew: string | null; first_name: string | null; tipped_cents: number;
  tip: { on: boolean; max_cents: number; net_cents: number; choices: Array<{ pct: number; cents: number }> } }

// The tip page from the job-done email and text, and from the client's job page: 10, 15 or 20 percent of the job's
// price before tax, or an amount of their own, paid by card on the next page.
export default async function TipPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ from?: string }> }) {
  const { token } = await params;
  const from = (await searchParams).from === 'account' ? 'account' : 'link';
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const b = await pageBrand('tip', token);
  const t = await server<Tip | null>('tip_page', { token });
  if (!t) notFound();
  return (
    <PageShell title="Tip your crew" intro={`${t.first_name ? `Thanks, ${t.first_name}. ` : ''}${t.service}, job ${t.job_number}${t.date ? `, ${longDay(t.date)}` : ''}${t.crew ? `, done by ${t.crew}` : ''}.`} trail={[['Tip']]} path="/tip" seo={b.seo}>
      <LookBanner />
      <section className="rounded-xl border border-border bg-card p-6">
        {t.tipped_cents > 0 ? <p role="status" className="mb-4 font-semibold text-emerald-800" data-testid="tip-thanks">Thank you: you tipped {dollars(t.tipped_cents)} on this job.</p> : null}
        {!t.tip.on ? <p className="text-foreground">Tips are not taken online right now. Thank you for thinking of the crew.</p>
          : !t.done ? <p className="text-foreground">You can tip once the job is done. We email you the link when the crew finishes.</p>
          : <ClientForm action={tipJob} label="Continue to pay the tip" hidden={{ token, from }} testId="tip-form">
              <TipChoices choices={t.tip.choices} max={t.tip.max_cents} />
              <p className="text-sm text-muted-foreground">The tip goes to the people who did and sold your job. It is paid by card on the next page.</p>
            </ClientForm>}
      </section>
    </PageShell>
  );
}
