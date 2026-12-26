import Link from 'next/link';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { door, showable } from '@/lib/db';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';
import { phoneDisplay } from '@/server/facts';

// From CarmaCars Messages: every text thread in one inbox, newest first, with the open thread beside the list. Replies
// go out through the shared phone line (the hub), so this page reads and links; it never holds a phone key.
interface Msg { direction: 'in' | 'out'; body: string; at: string }
interface Thread { id: string; phone: string; name: string | null; last_at: string; unread: number; opted_out: boolean; last: Msg | null; messages: Msg[] | null }
export default async function Messages({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const me = await requireStaff('/staff/messages');
  const id = (await searchParams).id ?? '';
  let threads: Thread[] = [], refused = '';
  try { threads = await door<Thread[]>(me, 'staff_read', 'messages', { id }); } catch (e) { refused = showable(e); }
  if (refused) return <><PageTitle title={COPY.messages.title} /><Empty>{refused}</Empty></>;
  const open = threads.find((t) => t.id === id) ?? null;
  return (
    <>
      <PageTitle title={COPY.messages.title} sub={COPY.messages.sub} />
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card title={`${threads.length} conversations`}>
          {threads.length === 0 ? <Empty>{COPY.messages.empty}</Empty> : (
            <ul className="divide-y divide-slate-100" data-testid="messages">
              {threads.map((t) => (
                <li key={t.id}>
                  <Link href={`/staff/messages?id=${t.id}`} className={`block py-3 ${t.id === id ? 'font-semibold' : ''}`}>
                    <span className="flex justify-between gap-2"><span>{t.name ?? phoneDisplay(t.phone)}{t.unread > 0 ? <span className="ml-2 rounded-full bg-red-700 px-1.5 text-xs text-white">{t.unread}</span> : null}</span><span className="text-xs text-slate-700">{when(t.last_at)}</span></span>
                    <span className="block truncate text-sm text-slate-700">{t.last ? `${t.last.direction === 'out' ? 'You: ' : ''}${t.last.body}` : ''}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={open ? (open.name ?? phoneDisplay(open.phone)) : 'Pick a conversation'}>
          {!open ? <Empty>{COPY.messages.pick}</Empty> : (
            <>
              <ol className="space-y-2">
                {(open.messages ?? []).map((m, i) => (
                  <li key={i} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.direction === 'out' ? 'ml-auto bg-primary text-primary-foreground' : 'bg-slate-100 text-slate-900'}`}>
                    <p className="break-words">{m.body}</p><p className={`mt-1 text-xs ${m.direction === 'out' ? 'text-slate-300' : 'text-slate-700'}`}>{when(m.at)}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-4 flex flex-wrap gap-2">
                <a href={`tel:${open.phone}`} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Call {phoneDisplay(open.phone)}</a>
                {open.opted_out ? <span className="self-center text-sm text-slate-700">{COPY.messages.optedOut}</span> : null}
              </p>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
