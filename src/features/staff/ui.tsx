import Link from 'next/link';

// Small portal parts shared by every staff and admin page.
export const when = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
const TONES: Record<string, string> = {
  new: 'bg-amber-100 text-amber-900', contacted: 'bg-sky-100 text-sky-900', qualified: 'bg-sky-100 text-sky-900', quoted: 'bg-indigo-100 text-indigo-900', won: 'bg-emerald-100 text-emerald-900',
  lost: 'bg-slate-200 text-slate-800', spam: 'bg-slate-200 text-slate-800', hot: 'bg-red-100 text-red-900', warm: 'bg-amber-100 text-amber-900', cold: 'bg-slate-200 text-slate-800',
  requested: 'bg-amber-100 text-amber-900', accepted: 'bg-emerald-100 text-emerald-900', expired: 'bg-slate-200 text-slate-800', declined: 'bg-slate-200 text-slate-800',
  sent: 'bg-emerald-100 text-emerald-900', queued: 'bg-amber-100 text-amber-900', failed: 'bg-red-100 text-red-900', suppressed: 'bg-slate-200 text-slate-800'
};
export function Pill({ value }: { value: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[value] ?? 'bg-slate-200 text-slate-800'}`}>{value.replace(/_/g, ' ')}</span>;
}
export function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-base font-bold text-slate-900">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
export function Tile({ label, value, href }: { label: string; value: number | string; href?: string }) {
  const body = <><p className="text-3xl font-bold text-slate-900">{value}</p><p className="mt-1 text-sm text-slate-700">{label}</p></>;
  return href ? <Link href={href} className="block rounded-xl border border-slate-200 bg-white p-5 hover:border-teal-600">{body}</Link> : <div className="rounded-xl border border-slate-200 bg-white p-5">{body}</div>;
}
export function Empty({ children }: { children: React.ReactNode }) { return <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-700">{children}</p>; }
export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return <header className="mb-6"><h1 className="text-2xl font-bold text-slate-900">{title}</h1>{sub ? <p className="mt-1 text-sm text-slate-700">{sub}</p> : null}</header>;
}
