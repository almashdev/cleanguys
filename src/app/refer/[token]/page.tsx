import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/page-shell';
import { CopyTag } from '@/features/checks/CopyTag';
import { FinderPart, type Finder } from '@/features/referrals/FinderPart';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { dollars, longDay } from '@/lib/money';
import { SITE } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Your CleanGuys referrals', description: 'Your referral link, the clients you sent and what you earned. This page is private to the link in your email.', path: '/refer', noindex: true });

interface View { first_name: string; code: string; link: string; active: boolean; rate_bp: number; min_cents: number; leads: number; jobs: number; earned_cents: number; sent_cents: number; preparing_cents: number; owed_cents: number;
  lines: Array<{ on: string; service: string; cents: number }>; payouts: Array<{ cents: number; sent: boolean; on: string }>; finder: Finder | null; companies: number; companies_active: number }
const signed = (c: number) => (c < 0 ? `-${dollars(-c)}` : dollars(c));

// A referral partner's own page (0129), opened by the private link in the email: numbers, never who the client is.
export default async function MyReferrals({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const v = await server<View | null>('referral_view', { token });
  if (!v) notFound();
  const fd = v.finder;
  const facts: Array<[string, string]> = [...(fd ? [['Companies', String(v.companies)], ['Active', String(v.companies_active)]] : [['Clients sent', String(v.leads)], ['Jobs paid', String(v.jobs)]]) as Array<[string, string]>, ['Earned', signed(v.earned_cents)], ['Paid to you', dollars(v.sent_cents)]];
  return (
    <PageShell title={v.first_name ? `Thanks, ${v.first_name}` : 'Your referrals'} intro={fd ? fd.fee_cents > 0 ? `You earn ${dollars(fd.fee_cents)} for each crew company that becomes active with us.` : 'The crew companies you handed over, and what you earned.' : `You earn ${v.rate_bp / 100}% of each new client's job before tax, once the job is done and paid.`} trail={[['Your referrals']]} path="/refer">
      <div className="space-y-10 text-lg text-foreground" data-testid="referral-page">
        {fd ? <FinderPart finder={fd} token={token} /> : v.active ? <section><h2 className="font-heading text-2xl font-bold">Your link and code</h2>
          <div className="mt-3 space-y-3"><p><CopyTag tag={v.link} /></p><p>If a client calls us, they can give your code: <strong>{v.code}</strong></p></div></section>
          : <p role="status">Your link is paused, so it brings no new clients. What you earned stays yours.</p>}
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{facts.map(([k, x]) => <div key={k} className="rounded-xl border border-border p-4"><dt className="text-base text-muted-foreground">{k}</dt><dd className="text-2xl font-bold">{x}</dd></div>)}</dl>
        <p>{v.preparing_cents > 0 ? `${dollars(v.preparing_cents)} is ${fd ? 'being prepared for' : 'on its way to'} you. ` : ''}{v.owed_cents > 0 ? `${dollars(v.owed_cents)} is waiting for the next payout.` : ''}{v.owed_cents < 0 ? 'A client was refunded after we paid you. Your next commissions make it up.' : ''} Payouts start at {dollars(v.min_cents)}.</p>
        <section><h2 className="font-heading text-2xl font-bold">What you earned</h2>
          {v.lines.length ? <ul className="mt-3 divide-y divide-border">{v.lines.map((e, i) => <li key={i} className="flex justify-between gap-4 py-3"><span>{e.service}<span className="block text-base text-muted-foreground">{longDay(e.on)}{e.cents < 0 ? ', client refunded' : ''}</span></span><span className="font-semibold">{signed(e.cents)}</span></li>)}</ul>
            : <p className="mt-3 text-muted-foreground">Nothing yet. {fd ? 'A company shows here when it becomes active.' : 'The first job shows here when it is done and paid.'}</p>}</section>
        {v.payouts.length ? <section><h2 className="font-heading text-2xl font-bold">Payouts</h2><ul className="mt-3 divide-y divide-border">{v.payouts.map((y, i) => <li key={i} className="flex justify-between gap-4 py-3"><span>{y.sent ? 'Sent' : 'Planned for'} {longDay(y.on)}</span><span className="font-semibold">{dollars(y.cents)}</span></li>)}</ul></section> : null}
      </div>
    </PageShell>
  );
}
