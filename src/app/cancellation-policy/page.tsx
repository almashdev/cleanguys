import type { Metadata } from 'next';
import Link from 'next/link';
import { sharedRead } from '@almash/kit/db';
import { PageShell } from '@/components/page-shell';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMeta(SITE, PAGES.cancellation);
export const revalidate = 300;

// From CarmaCars /cancellation-policy. The numbers are read from the settings the database applies when a job is
// cancelled or moved (0032, 0033, 0044), so this page never disagrees with a client's refund.
interface Policy { free_hours: number; late_hours: number; mid_pct: number; late_pct: number; reschedule_max: number; reschedule_min_hours: number; deposit_pct: number; deposit_min_cents: number }
const FALLBACK: Policy = { free_hours: 48, late_hours: 24, mid_pct: 25, late_pct: 50, reschedule_max: 2, reschedule_min_hours: 24, deposit_pct: 25, deposit_min_cents: 50000 };
async function policy(): Promise<Policy> {
  if (process.env.NEXT_PHASE === 'phase-production-build' || !process.env.DATABASE_URL) return FALLBACK;
  try { return { ...FALLBACK, ...(await sharedRead('cancel_policy', () => server<Partial<Policy>>('cancel_policy'))) }; } catch { return FALLBACK; }
}

export default async function Cancellation() {
  const p = await policy();
  const items: Array<[string, string]> = [
    ['Moving the date', `Move a job from your account. The price stays the same. You can move a job online ${p.reschedule_max} times, and not inside ${p.reschedule_min_hours} hours of the visit. After that, contact us.`],
    [`Cancelling ${p.free_hours} hours or more before`, 'No fee. If you paid a deposit, it comes back in full.'],
    [`Cancelling between ${p.late_hours} and ${p.free_hours} hours before`, `A fee of ${p.mid_pct} percent of the job total applies. It is taken from your deposit and is never more than the deposit.`],
    [`Cancelling less than ${p.late_hours} hours before`, `A fee of ${p.late_pct} percent of the job total applies. It is taken from your deposit and is never more than the deposit.`],
    ['The deposit', `Larger jobs need a deposit of ${p.deposit_pct} percent of the total, paid when you book and counted toward the total. It applies to jobs of $${Math.round(p.deposit_min_cents / 100)} or more.`]
  ];
  return (
    <PageShell title="Cancellation policy" intro="How to move or cancel a job, and what happens to your deposit." trail={[['Cancellation policy']]} path="/cancellation-policy">
      <dl className="space-y-8">
        {items.map(([q, a]) => (<div key={q}><dt><h2 className="font-heading text-2xl font-bold text-foreground">{q}</h2></dt><dd className="mt-2 text-lg leading-relaxed text-muted-foreground">{a}</dd></div>))}
      </dl>
      <p className="mt-12 text-lg">The service agreement you sign shows the same terms. Questions? <Link href="/contact" className="text-primary underline">Contact CleanGuys</Link> or read <Link href="/how-it-works" className="text-primary underline">how it works</Link>.</p>
    </PageShell>
  );
}
