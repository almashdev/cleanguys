import Link from 'next/link';
import { signOutSub } from '@/server/actions/sub';

// The frame of the subcontractor portal: the company's name, the menu, sign out. Big tap targets for a phone on site.
const MENU: Array<[string, string]> = [['/subcontractor', 'Home'], ['/subcontractor/jobs', 'Jobs'], ['/subcontractor/calendar', 'Calendar'], ['/subcontractor/onboarding', 'Account'], ['/subcontractor/earnings', 'Earnings'], ['/subcontractor/site', 'My site'], ['/subcontractor/guide', 'Guide']];
export function SubShell({ name, unread, children }: { name: string; unread: number; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 pt-20 text-slate-900">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-1 gap-y-2 px-4 py-2">
          <nav aria-label="Subcontractor" className="flex flex-1 flex-wrap gap-1">
            {MENU.map(([href, label]) => (
              <Link key={href} href={href} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100">
                {label}{href === '/subcontractor' && unread > 0 ? <span className="ml-1.5 rounded-full bg-red-700 px-1.5 text-xs text-white" aria-label={`${unread} unread`}>{unread}</span> : null}
              </Link>))}
          </nav>
          <p className="text-sm text-slate-700">{name}</p>
          <form action={signOutSub}><button type="submit" className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800">Sign out</button></form>
        </div>
      </div>
      <div className="pmain mx-auto max-w-5xl px-4 py-6">{children}</div>
    </div>
  );
}
