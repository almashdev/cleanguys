import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/page-shell';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { server } from '@/lib/db';
import { pageMeta } from '@/lib/meta';
import { saveReview } from '@/server/actions/review';
import { facts } from '@/server/facts';
import { brandName, privateSeo } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const name = await brandName();
  return pageMeta(await privateSeo(), { title: `Review your ${name} job`, description: `Tell ${name} how your job went. This page is private to the link in your email and is not listed in search.`, path: '/review', noindex: true });
}
interface View { missing?: boolean; job_number: string; service: string; crew: string | null; stars: number | null; note: string | null; done: boolean }

// From CarmaCars /review: the page behind the "how did we do" email. One to five stars and a note; saving again changes the
// review. A good review links to Google; a poor one is a quality flag for Dispatch (app.sub_rate_do).
export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const [v, f] = await Promise.all([server<View>('review_view', { token }), facts()]);
  if (v.missing) notFound();
  return (
    <PageShell title="How did we do?" intro={`${v.service}, job ${v.job_number}${v.crew ? `, done by ${v.crew}` : ''}.`} trail={[['Review']]} path={`/review/${token}`}>
      <section className="rounded-xl border border-border bg-card p-6">
        {!v.done ? <p className="text-foreground">You can review the job once it is done.</p> : (
          <ClientForm action={saveReview} label={v.stars ? 'Change my review' : 'Send my review'} hidden={{ token }} testId="review-form">
            <fieldset><legend className="mb-2 text-sm font-semibold">Your rating</legend>
              <div className="flex flex-wrap gap-3">{[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-border px-4 text-base font-semibold has-[:checked]:bg-primary has-[:checked]:text-primary-foreground">
                  <input type="radio" name="stars" value={n} defaultChecked={v.stars === n} required className="sr-only" />{n} {n === 1 ? 'star' : 'stars'}</label>))}</div>
            </fieldset>
            <label className={labelCls}>What should we know? (optional)<textarea name="note" rows={4} maxLength={1000} defaultValue={v.note ?? ''} className={field} /></label>
          </ClientForm>
        )}
        {v.stars && v.stars >= 4 && f.reviews_google_url ? <p className="mt-6 text-foreground">Glad it went well. It helps a lot if you also <a href={f.reviews_google_url} rel="noopener noreferrer" className="text-primary underline">share it on Google</a>.</p> : null}
      </section>
    </PageShell>
  );
}
