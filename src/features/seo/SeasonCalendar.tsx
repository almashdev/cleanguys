import Link from 'next/link';
import { QUOTE_SERVICES } from '@/lib/quote-options';
import { MONTHS } from '@/lib/seo/season';
import { seasonCalendar } from '@/features/site-pages/service-sections';
import { EMPTY_BLOG } from '@/features/site-pages/copy';
import { services } from '@/lib/services';

/** What the blog and notes pages show before the first post: the good months of every service and what each one includes. */
export function SeasonCalendar() {
  const cal = seasonCalendar(QUOTE_SERVICES);
  const has = (slug: string) => services.some((s) => s.slug === slug);
  return (
    <div data-testid="season-calendar">
      <p className="text-lg text-muted-foreground">{EMPTY_BLOG.lead}</p>
      {cal ? (
        <section className="mt-10">
          <h2 className="font-heading text-3xl font-bold text-foreground">{EMPTY_BLOG.calendar}</h2>
          <ul className="mt-6 divide-y divide-border">
            {cal.rows.map((r) => (
              <li key={r.slug} className="grid gap-2 py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center sm:gap-6">
                <span className="text-lg font-semibold text-foreground">{has(r.slug) ? <Link href={`/services/${r.slug}`} className="inline-flex min-h-11 items-center hover:text-primary">{r.name}</Link> : r.name}</span>
                <span className="min-w-0">
                  {/* the strip repeats the words beside it, so a screen reader skips it */}
                  <span aria-hidden="true" className="grid grid-cols-12 gap-1">{r.months.map((on, i) => <span key={i} className={`flex h-8 items-center justify-center rounded text-sm font-semibold ${on ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}>{MONTHS[i]!.slice(0, 1)}</span>)}</span>
                  <span className="mt-2 block text-base text-muted-foreground">{r.span}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">Good months for Toronto. Source: {cal.source}.</p>
        </section>
      ) : null}
      <section className="mt-12">
        <h2 className="font-heading text-3xl font-bold text-foreground">{EMPTY_BLOG.services}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {services.map((s) => <li key={s.slug}><Link href={`/services/${s.slug}`} className="block h-full rounded-xl border border-border p-5 hover:border-primary"><span className="block text-xl font-semibold text-foreground">{s.name}</span><span className="mt-1 block text-base text-muted-foreground">{s.description}</span></Link></li>)}
        </ul>
        <p className="mt-8 text-lg text-muted-foreground"><Link href="/faq" className="text-primary underline">Read the questions and answers</Link> or <Link href="/quote" className="text-primary underline">get a free estimate</Link>.</p>
      </section>
    </div>
  );
}
