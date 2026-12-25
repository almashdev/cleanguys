import type { CityLocal } from '@/lib/seo/city';

/** The year of a city: the average temperature of each month as a column, and under it the months that suit each group of services. */
export function SeasonStrip({ season }: { season: CityLocal['season'] }) {
  const lo = Math.min(...season.temps.map((t) => t.temp)); const hi = Math.max(...season.temps.map((t) => t.temp));
  return (
    <div className="mt-8 rounded-2xl border border-border p-4 sm:p-6" data-testid="season-strip">
      {/* twelve columns; with larger text the months wrap to a second row, so no number runs into the next */}
      <ol className="grid grid-cols-[repeat(auto-fit,minmax(1.05rem,1fr))] gap-x-1 gap-y-3 sm:grid-cols-[repeat(auto-fit,minmax(2.2rem,1fr))] sm:gap-x-2">
        {season.temps.map((t) => (
          <li key={t.month} className="flex min-w-0 flex-col items-center">
            <span className="flex h-28 w-full items-end" aria-hidden="true"><span className="block w-full rounded-t bg-primary/25" style={{ height: `${12 + ((t.temp - lo) / (hi - lo)) * 88}%` }} /></span>
            <span className="mt-1 text-xs font-semibold tabular-nums text-foreground sm:text-base">{Math.round(t.temp)}°</span>
            <span className="text-xs text-muted-foreground sm:text-base"><span aria-hidden="true"><span className="sm:hidden">{t.month.slice(0, 1)}</span><span className="hidden sm:inline">{t.month.slice(0, 3)}</span></span><span className="sr-only">{t.month}</span></span>
          </li>
        ))}
      </ol>
      <ul className="mt-6 space-y-5">
        {season.rows.map((r) => (
          <li key={r.span}>
            <p className="break-words text-lg text-foreground"><span className="font-semibold">{r.names.join(', ')}</span><span className="text-muted-foreground">: {r.span}</span></p>
            <span aria-hidden="true" className="mt-2 grid grid-cols-12 gap-1 sm:gap-2">{r.months.map((on, i) => <span key={i} className={`h-3 rounded-full ${on ? 'bg-primary' : 'bg-secondary'}`} />)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
