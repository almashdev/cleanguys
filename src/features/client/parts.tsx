import Link from 'next/link';

// Small parts the client's account pages share.
export const mainButton = 'inline-flex min-h-12 items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-primary-foreground hover:opacity-90';
export const quietButton = 'inline-flex min-h-12 items-center justify-center rounded-md border border-border bg-background px-6 text-base font-semibold text-foreground hover:border-teal-600';
/** One line of a list that opens a page: what it is, a second line, and an amount or a state on the right. */
export function LinkRow({ href, title, under, right, guide }: { href: string; title: string; under?: string; right?: string; guide?: string }) {
  return (
    <li><Link href={href} data-guide={guide} className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-md px-2 py-2.5 hover:bg-slate-50">
      <span className="min-w-0"><span className="block font-semibold text-teal-800 underline">{title}</span>{under ? <span className="block text-sm text-slate-700">{under}</span> : null}</span>
      {right ? <span className="max-w-[45%] shrink-0 text-right text-sm font-semibold text-slate-900">{right}</span> : null}
    </Link></li>
  );
}
export const rows = 'divide-y divide-slate-100';
