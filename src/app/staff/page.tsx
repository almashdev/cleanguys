import type { ComponentProps } from 'react';
import Link from 'next/link';
import { AlarmClock, Briefcase, Eye, FileText, Inbox, ListTodo, UserRoundX, Users } from 'lucide-react';
import { TodayHero } from '@almash/kit/ui/today';
import { ActionForm } from '@/features/staff/ActionForm';
import { mayOpen } from '@/features/staff/menu';
import { BTN2, Card, Empty, when, Numbers } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { closeTodo } from '@/server/actions/staff';
import { requireStaff, type Staff } from '@/server/session';

interface Overview { open_leads: number; unassigned_leads: number; quotes_open: number; jobs_today: number; open_todos: number; my_todos: number; overdue_todos: number; requests_today: number; visitors_now: number; emails_failed: number }
interface Todo { id: string; title: string; detail: string | null; due_at: string | null; url: string | null; overdue: boolean; assignee_name: string | null }
interface Activity { id: number; at: string; summary: string; url: string | null }

// the buttons of the head: the pages each role opens most (features/staff/menu.ts has the same role rules)
const ACTIONS: Record<Staff['role'], ReadonlyArray<readonly [string, string]>> = {
  admin: [['Leads', '/staff/leads'], ['Schedule', '/staff/schedule'], ['Jobs', '/staff/jobs']],
  sales: [['Leads', '/staff/leads'], ['Quotes', '/staff/quotes'], ['Messages', '/staff/messages']],
  dispatch: [['Schedule', '/staff/schedule'], ['Jobs', '/staff/jobs'], ['Messages', '/staff/messages']],
  finance: [['Payments', '/staff/payments'], ['Payouts', '/staff/payouts'], ['Approvals', '/staff/approvals']]
};
// a figure this role may not open is a plain box, not a link
function TileLink({ href, ...rest }: ComponentProps<'a'> & { href: string }) {
  return href ? <Link href={href} {...rest} /> : <div {...(rest as ComponentProps<'div'>)} />;
}
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default async function StaffHome() {
  const me = await requireStaff('/staff');
  // each section has its own fallback: one read that fails (the database busy) leaves the rest of the page (CarmaCars r46)
  const none = () => null;
  const [oR, todosR, activityR] = await Promise.all([door<Overview>(me, 'staff_read', 'overview').catch(none), door<Todo[]>(me, 'staff_read', 'todos').catch(none), door<Activity[]>(me, 'staff_read', 'activity').catch(none)]);
  const o: Overview = oR ?? { open_leads: 0, unassigned_leads: 0, quotes_open: 0, jobs_today: 0, open_todos: 0, my_todos: 0, overdue_todos: 0, requests_today: 0, visitors_now: 0, emails_failed: 0 };
  const todos = todosR ?? [], activity = activityR ?? [];
  const missed = [oR ? '' : 'the counts', todosR ? '' : 'Next up', activityR ? '' : 'the latest activity'].filter(Boolean);
  const sales = me.role === 'admin' || me.role === 'sales';

  const now = new Date();
  const toronto = (f: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', ...f }).format(now);
  const hour = Number(toronto({ hour: 'numeric', hourCycle: 'h23' }));
  const open = oR ? oR.open_todos : todosR?.length;
  const waiting = [
    open ? `${count(open, 'To-do waits', 'To-dos wait')} for you${o.overdue_todos ? `, ${o.overdue_todos} overdue` : ''}.` : '',
    sales && o.unassigned_leads ? `${count(o.unassigned_leads, 'lead has', 'leads have')} no owner.` : ''
  ].filter(Boolean).join(' ');
  const lead = waiting || (open === 0 && oR ? 'Nothing is waiting on you.' : 'The figures did not load. The page tries again in a moment.');
  const note = oR ? undefined : 'Not loaded';
  const only = (href: string) => (sales ? href : '');

  return (
    <>
      <TodayHero link={TileLink} eyebrow={toronto({ weekday: 'long', month: 'long', day: 'numeric' })} title={`Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}`} lead={lead}
        actions={ACTIONS[me.role].map(([label, href]) => ({ label, href }))}
        tiles={[
          { label: 'Requests today', value: o.requests_today, href: only('/staff/leads'), icon: <Inbox />, note },
          { label: 'Leads with no owner', value: o.unassigned_leads, href: only('/staff/leads?who=unassigned'), icon: <UserRoundX />, urgent: sales, note },
          { label: 'Open To-dos', value: o.open_todos, href: '/staff/todos', icon: <ListTodo />, note },
          { label: 'Visitors on the site now', value: o.visitors_now, href: only('/staff/visitors'), icon: <Eye />, note },
          { label: 'Open leads', value: o.open_leads, href: only('/staff/leads'), icon: <Users />, note },
          { label: 'Quote requests open', value: o.quotes_open, href: only('/staff/quotes'), icon: <FileText />, note },
          { label: 'Jobs today', value: o.jobs_today, href: '/staff/jobs', icon: <Briefcase />, note },
          { label: 'Overdue To-dos', value: o.overdue_todos, href: '/staff/todos', icon: <AlarmClock />, urgent: true, note }
        ]} />
      {missed.length ? <p role="status" className="mb-4 rounded-md bg-amber-100 px-4 py-2 text-sm text-amber-900">Not loaded this time: {missed.join(', ')}. The page tries again in a moment.</p> : null}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Next up" action={<Link href="/staff/todos" className={BTN2}>All To-dos</Link>}>
          {todos.length === 0 ? <Empty>Nothing waiting. New requests appear here the moment they arrive.</Empty> : (
            <ul className="today-rows">
              {todos.slice(0, 8).map((t) => (
                <li key={t.id} className="today-row">
                  <div className="today-row__main">
                    {t.url ? <Link href={t.url} className="today-row__open"><Numbers text={t.title} /></Link> : <span className="font-semibold"><Numbers text={t.title} /></span>}
                    <p className="text-sm text-slate-700">{[t.detail, t.due_at ? `due ${when(t.due_at)}` : '', t.overdue ? 'overdue' : ''].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="today-row__acts"><ActionForm action={closeTodo} label="Done" tone="quiet" hidden={{ id: t.id }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Latest activity">
          {activity.length === 0 ? <Empty>Activity shows here as requests and messages come in.</Empty> : (
            <ul className="today-rows">
              {activity.slice(0, 10).map((a) => (
                <li key={a.id} className="today-row">
                  <div className="today-row__main text-sm">
                    {a.url && sales && mayOpen(me.role, a.url) ? <Link href={a.url} className="today-row__open">{a.summary}</Link> : <span className="font-semibold">{a.summary}</span>}
                    <p className="text-slate-700">{when(a.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
