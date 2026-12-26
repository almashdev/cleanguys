import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when, Numbers } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door } from '@/lib/db';
import { closeTodo, snoozeTodo } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

interface Todo { id: string; title: string; detail: string | null; due_at: string | null; url: string | null; overdue: boolean; assignee_name: string | null; role: string | null }
export default async function Todos() {
  const me = await requireStaff('/staff/todos');
  const todos = await door<Todo[]>(me, 'staff_read', 'todos');
  return (
    <>
      <PageTitle title={COPY.todos.title} sub={COPY.todos.sub} />
      <Card title={`${todos.length} open`}>
        {todos.length === 0 ? <Empty>{COPY.todos.empty}</Empty> : (
          <Listed id="todos" filters={['For', 'State']} by={todos.map((t) => ({ Name: t.title, For: t.assignee_name ?? t.role, State: t.overdue ? 'Overdue' : 'In time' }))}><ul className="divide-y divide-slate-100">
            {todos.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  {t.url ? <Link href={t.url} className="font-semibold text-slate-900 underline"><Numbers text={t.title} /></Link> : <span className="font-semibold"><Numbers text={t.title} /></span>}
                  <p className="text-sm text-slate-700">{[t.detail, t.due_at ? `due ${when(t.due_at)}` : null, t.overdue ? 'overdue' : null, t.assignee_name ?? (t.role ? `for ${t.role}` : null)].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex flex-wrap gap-2"><ActionForm action={snoozeTodo} label="Tomorrow" tone="quiet" hidden={{ id: t.id }} /><ActionForm action={closeTodo} label="Done" hidden={{ id: t.id }} /></div>
              </li>
            ))}
          </ul></Listed>
        )}
      </Card>
    </>
  );
}
