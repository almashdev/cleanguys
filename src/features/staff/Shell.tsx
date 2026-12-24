import Link from 'next/link';
import type { Staff } from '@/server/session';
import { MotionPauseToggle } from '@almash/kit/motion';
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer';
import { StaffHelp } from '@/features/guide-me/Help';
import { WhatsNew } from '@/features/whats-new/WhatsNew';

// The one frame for the staff portal and the admin pages: the same menu for everyone, with the entries a role may use.
const MENU: Array<{ href: string; label: string; roles?: string[] }> = [
  { href: '/staff', label: 'Overview' },
  { href: '/staff/todos', label: 'To do' },
  { href: '/staff/live', label: 'Live' },
  { href: '/staff/unanswered', label: 'Unanswered', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/messages', label: 'Messages', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/chat', label: 'Live chat', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/search', label: 'Search', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/leads', label: 'Leads', roles: ['admin', 'sales'] },
  { href: '/staff/listings', label: 'Listings', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/social', label: 'Social plan', roles: ['admin', 'sales'] },
  { href: '/staff/quotes', label: 'Quotes', roles: ['admin', 'sales'] },
  { href: '/staff/jobs', label: 'Jobs', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/schedule', label: 'Schedule', roles: ['admin', 'sales', 'dispatch', 'finance'] },
  { href: '/staff/subcontractors', label: 'Subcontractors', roles: ['admin', 'dispatch', 'finance', 'sales'] },
  { href: '/staff/reviews', label: 'Reviews', roles: ['admin', 'sales', 'dispatch'] },
  { href: '/staff/company-documents', label: 'Company documents', roles: ['admin'] },
  { href: '/staff/check-ins', label: 'Check-ins', roles: ['admin', 'dispatch'] },
  { href: '/staff/incidents', label: 'Problems', roles: ['admin', 'dispatch'] },
  { href: '/staff/kpis', label: 'Numbers', roles: ['admin', 'finance', 'sales'] },
  { href: '/staff/payments', label: 'Payments', roles: ['admin', 'finance'] },
  { href: '/staff/tips', label: 'Tips' },
  { href: '/staff/payouts', label: 'Payouts', roles: ['admin', 'finance'] },
  { href: '/staff/accounting', label: 'Accounting', roles: ['admin', 'finance'] },
  { href: '/staff/approvals', label: 'Approvals', roles: ['admin', 'finance'] },
  { href: '/staff/disputes', label: 'Disputes', roles: ['admin', 'finance'] },
  { href: '/staff/data-checks', label: 'Data checks', roles: ['admin', 'dispatch', 'finance', 'sales'] },
  { href: '/staff/visitors', label: 'Visitors', roles: ['admin', 'sales'] },
  { href: '/staff/seo', label: 'SEO' },
  { href: '/staff/games', label: 'Prize games', roles: ['admin', 'sales'] },
  { href: '/staff/alerts', label: 'Alerts' },
  { href: '/staff/guide', label: 'Guide' },
  { href: '/staff/academy', label: 'Academy' },
  { href: '/staff/work-chats', label: 'Work chats' },
  { href: '/staff/agents', label: 'Agents' },
  { href: '/staff/bug-reports', label: 'Bug reports' },
  { href: '/admin', label: 'Jobs and money', roles: ['admin'] },
  { href: '/staff/promos', label: 'Promo codes', roles: ['admin'] },
  { href: '/admin/sites', label: 'Partner sites', roles: ['admin'] },
  { href: '/admin/settings', label: 'Settings', roles: ['admin'] },
  { href: '/admin/payouts', label: 'Payouts to banks', roles: ['admin'] },
  { href: '/admin/staff-access', label: 'Staff access', roles: ['admin'] },
  { href: '/admin/logs', label: 'Logs', roles: ['admin'] },
  { href: '/admin/audit', label: 'Audit', roles: ['admin'] },
  { href: '/admin/academy', label: 'Academy setup', roles: ['admin'] },
  { href: '/admin/deck', label: 'Investor deck', roles: ['admin'] },
  { href: '/admin/investors', label: 'Investors', roles: ['admin'] }
];
export function StaffShell({ me, name, unread, children }: { me: Staff; name: string; unread: number; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 pt-20 text-slate-900">
      <div className="border-b border-slate-200 bg-white">
        <div className="staff-frame mx-auto flex max-w-7xl flex-wrap items-center gap-x-1 gap-y-2 px-4 py-2">
          <nav aria-label="Staff" className="flex flex-1 flex-wrap gap-1">
            {MENU.filter((m) => !m.roles || m.roles.includes(me.role)).map((m) => (
              <Link key={m.href} href={m.href} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold text-slate-800 hover:bg-slate-100">
                {m.label}{m.href === '/staff/alerts' && unread > 0 ? <span className="ml-1.5 rounded-full bg-red-700 px-1.5 text-xs text-white" aria-label={`${unread} unread`}>{unread}</span> : null}
              </Link>
            ))}
          </nav>
          <p className="text-sm text-slate-700">{name} · {me.role}</p>
          <WhatsNew me={me} />
          <StaffHelp role={me.role} />
          <MotionPauseToggle className="mo-pause text-slate-700" />
          <form action="/sso/logout" method="post"><button type="submit" className="min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800">Sign out</button></form>
        </div>
        {me.grace ? <p role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">The sign-in service is not answering. You can keep working for now; money actions wait until it is back.</p> : null}
      </div>
      {/* .pmain: the part RouteProgress swaps for the next page's skeleton, so the menu stays put */}
      <div className="pmain staff-frame mx-auto max-w-7xl px-4 py-6">{children}</div>
      <VoiceEnhancer buttonClass="min-h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800" />
    </div>
  );
}
