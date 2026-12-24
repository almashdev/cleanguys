import Link from 'next/link';

// Parts the older Admin lists share: the search box, the filter row and one labelled fact.
export const deskInput = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base sm:text-sm';
export function DeskSearch({ action, label, hint, q, button, clear, keep = {} }: { action: string; label: string; hint: string; q: string; button: string; clear: string; keep?: Record<string, string> }) {
  return (
    <form role="search" action={action} className="mb-4 flex flex-wrap items-end gap-2">
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label className="w-full text-sm font-semibold sm:w-auto">{label}<input name="q" type="search" defaultValue={q} placeholder={hint} className={`${deskInput} sm:w-80`} /></label>
      <button className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">{button}</button>
      {q ? <Link href={action} className="inline-flex min-h-11 items-center px-2 text-sm underline">{clear}</Link> : null}
    </form>
  );
}
export function DeskFilters({ label, items }: { label: string; items: Array<{ href: string; text: string; on: boolean }> }) {
  return (
    <nav aria-label={label} className="mb-4 flex flex-wrap gap-2">
      {items.map((i) => <Link key={i.href} href={i.href} aria-current={i.on ? 'page' : undefined} className={`inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold ${i.on ? 'bg-primary text-primary-foreground' : 'border border-slate-300 bg-white text-slate-800 hover:border-teal-600'}`}>{i.text}</Link>)}
    </nav>
  );
}
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-slate-700">{label}</dt><dd className="break-words text-sm font-semibold text-slate-900">{children}</dd></div>;
}
