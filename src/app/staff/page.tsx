import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Tile, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { closeTodo } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Overview { open_leads: number; unassigned_leads: number; quotes_open: number; jobs_today: number; open_todos: number; my_todos: number; overdue_todos: number; requests_today: number; visitors_now: number; emails_failed: number }
interface Todo { id: string; title: string; detail: string | null; due_at: string | null; url: string | null; overdue: boolean; assignee_name: string | null }
interface Activity { id: number; at: string; summary: string; url: string | null }

export default async function StaffHome() {
  const me = await requireStaff('/staff');
  const [o, todos, activity] = await Promise.all([door<Overview>(me, 'staff_read', 'overview'), door<Todo[]>(me, 'staff_read', 'todos'), door<Activity[]>(me, 'staff_read', 'activity')]);
  const sales = me.role === 'admin' || me.role === 'sales';
  return (
    <>
      <PageTitle title="Overview" sub="What needs you now. This page updates by itself." />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Tile label="Requests today" value={o.requests_today} href={sales ? '/staff/leads' : undefined} />
        <Tile label="Leads with no owner" value={o.unassigned_leads} href={sales ? '/staff/leads?who=unassigned' : undefined} />
        <Tile label="Open To-dos" value={o.open_todos} href="/staff/todos" />
        <Tile label="Visitors on the site now" value={o.visitors_now} href={sales ? '/staff/visitors' : undefined} />
        <Tile label="Open leads" value={o.open_leads} />
        <Tile label="Quote requests open" value={o.quotes_open} />
        <Tile label="Jobs today" value={o.jobs_today} />
        <Tile label="Overdue To-dos" value={o.overdue_todos} href="/staff/todos" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Next up" action={<Link href="/staff/todos" className="text-sm font-semibold text-teal-800 underline">All To-dos</Link>}>
          {todos.length === 0 ? <Empty>Nothing waiting. New requests appear here the moment they arrive.</Empty> : (
            <ul className="divide-y divide-slate-100">
              {todos.slice(0, 8).map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    {t.url ? <Link href={t.url} className="font-semibold text-slate-900 underline">{t.title}</Link> : <span className="font-semibold">{t.title}</span>}
                    <p className="text-sm text-slate-700">{t.detail}{t.due_at ? ` · due ${when(t.due_at)}` : ''}{t.overdue ? ' · overdue' : ''}</p>
                  </div>
                  <ActionForm action={closeTodo} label="Done" tone="quiet" hidden={{ id: t.id }} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Latest activity">
          {activity.length === 0 ? <Empty>Activity shows here as requests and messages come in.</Empty> : (
            <ul className="divide-y divide-slate-100">
              {activity.slice(0, 10).map((a) => <li key={a.id} className="py-2 text-sm"><span className="text-slate-700">{when(a.at)}</span> {a.url && sales ? <Link href={a.url} className="font-medium text-slate-900 underline">{a.summary}</Link> : <span className="font-medium">{a.summary}</span>}</li>)}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
