import Link from 'next/link';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { door, showable } from '@/lib/db';
import { requireStaff } from '@/server/session';

// From CarmaCars Unanswered (1061): every new lead and every text with no reply, oldest first, late ones marked.
interface Row { kind: 'lead' | 'text'; ref: string; who: string; since: string; preview: string; url: string; minutes: number; late: boolean; phone: string | null }
const wait = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} days`);
export default async function Unanswered() {
  const me = await requireStaff('/staff/unanswered');
  let v: { sla_minutes: number; rows: Row[] }, refused = '';
  try { v = await door<{ sla_minutes: number; rows: Row[] }>(me, 'staff_read', 'unanswered'); } catch (e) { refused = showable(e); v = { sla_minutes: 0, rows: [] }; }
  if (refused) return <><PageTitle title="Unanswered" /><Empty>{refused}</Empty></>;
  const late = v.rows.filter((r) => r.late).length;
  return (
    <>
      <PageTitle title="Unanswered" sub={`Every new lead and every customer text with no reply, oldest first. Past ${v.sla_minutes} minutes a lead is late.`} />
      <Card title={`${v.rows.length} waiting${late ? `, ${late} late` : ''}`}>
        {v.rows.length === 0 ? <Empty>Every lead and text is answered.</Empty> : (
          <ul className="divide-y divide-slate-100" data-testid="unanswered">
            {v.rows.map((r) => (
              <li key={`${r.kind}-${r.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{r.who} <span className="text-sm font-normal text-slate-700">· {r.kind === 'lead' ? 'New lead' : 'Text'} · since {when(r.since)}</span></p>
                  <p className="break-words text-sm text-slate-700">{r.preview}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm font-semibold ${r.late ? 'text-red-800' : 'text-slate-800'}`}>{wait(r.minutes)}</span>
                  {r.phone ? <a href={`tel:${r.phone}`} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Call</a> : null}
                  <Link href={r.url} className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900">{r.kind === 'lead' ? 'Open' : 'Reply'}</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
