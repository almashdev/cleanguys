import Link from 'next/link';
import { dayClockTo } from '@/lib/clock';

// Small portal parts shared by every staff and admin page.
// the kit clock: the same text on the server and in the browser (CarmaCars r46)
export const when = (iso: string | null | undefined): string => (iso ? dayClockTo(iso) : '');
/** A second action as a button, never a bare underlined link (44 px on a phone). */
export const BTN2 = 'inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:border-teal-600';
const TONES: Record<string, string> = {
  new: 'bg-amber-100 text-amber-900', contacted: 'bg-sky-100 text-sky-900', qualified: 'bg-sky-100 text-sky-900', quoted: 'bg-indigo-100 text-indigo-900', won: 'bg-emerald-100 text-emerald-900',
  lost: 'bg-slate-200 text-slate-800', spam: 'bg-slate-200 text-slate-800', hot: 'bg-red-100 text-red-900', warm: 'bg-amber-100 text-amber-900', cold: 'bg-slate-200 text-slate-800',
  requested: 'bg-amber-100 text-amber-900', accepted: 'bg-emerald-100 text-emerald-900', expired: 'bg-slate-200 text-slate-800', declined: 'bg-slate-200 text-slate-800',
  sent: 'bg-emerald-100 text-emerald-900', queued: 'bg-amber-100 text-amber-900', failed: 'bg-red-100 text-red-900', suppressed: 'bg-slate-200 text-slate-800'
};
export function Pill({ value }: { value: string }) {
  return <span className={`inline-block whitespace-nowrap rounded-full first-letter:uppercase px-2.5 py-0.5 text-xs font-semibold ${TONES[value] ?? 'bg-slate-200 text-slate-800'}`}>{value.replace(/_/g, ' ')}</span>;
}
/** A line of words whose job, quote and invoice numbers never break in two at the end of a line. */
export function Numbers({ text }: { text: string }) {
  return <>{text.split(/(CG-[A-Z]-\d+)/).map((t, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{t}</span> : t))}</>;
}
export function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3"><h2 className="text-base font-bold text-slate-900">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
/** CarmaCars b7ac4b3f (owner: "you can fit more than 2 buttons side by side on the top dash"): a phone shows three Today tiles a row. */
export const TILE_GRID = 'grid grid-cols-3 gap-2 max-[359px]:grid-cols-2 sm:grid-cols-2 sm:gap-4 md:grid-cols-4';
/** Amounts are longer than counts: two a row on a phone. */
export const MONEY_GRID = 'grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4';
export function Tile({ label, value, href }: { label: string; value: number | string; href?: string }) {
  const body = <><p className={`${String(value).length > 6 ? 'text-lg leading-8 sm:text-xl xl:text-2xl' : 'text-2xl sm:text-3xl'} font-bold text-slate-900`}>{value}</p><p className="mt-1 break-words text-xs text-slate-700 sm:text-sm">{label}</p></>;
  return href ? <Link href={href} className="block rounded-xl border border-slate-200 bg-white p-3 sm:p-5 hover:border-teal-600">{body}</Link> : <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-5">{body}</div>;
}
/** A page the person may not open, or a refusal of the database: a title, the reason and a way back, never a bare sentence. */
export function Refused({ why }: { why: string }) {
  return <><PageTitle title="This page cannot be opened" /><Empty>{why} Go to <Link href="/staff" className="underline">your overview</Link> or ask an Admin.</Empty></>;
}
export function Empty({ children }: { children: React.ReactNode }) { return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">{children}</p>; }
export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return <header className="mb-6"><h1 className="text-2xl font-bold text-slate-900">{title}</h1>{sub ? <p className="mt-1 text-sm text-slate-700">{sub}</p> : null}</header>;
}
