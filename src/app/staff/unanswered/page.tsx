import Link from 'next/link';
import { COPY, WAITS, sla, wait } from '@/features/staff-ops/copy';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { env } from '@/lib/env';
import { requireStaff } from '@/server/session';
import { Phone } from '@/features/staff/Phone';
import { covered } from '@/lib/phone';
import { phoneDisplay } from '@/server/facts';

// Everyone who waits for a person in this site (1061, 0230), oldest first, late ones marked. Texts and calls live in the hub.
interface Row { kind: string; ref: string; who: string; since: string; preview: string; url: string; minutes: number; late: boolean; phone: string | null }
const CAN_CALL: Record<string, 'lead' | 'text' | 'chat'> = { lead: 'lead', text: 'text', chat: 'chat' };
export default async function Unanswered() {
  const me = await requireStaff('/staff/unanswered');
  let v: { sla_minutes: number; rows: Row[] }, refused = '';
  try { v = await door<{ sla_minutes: number; rows: Row[] }>(me, 'staff_read', 'unanswered'); } catch (e) { refused = showable(e); v = { sla_minutes: 0, rows: [] }; }
  if (refused) return <><PageTitle title="Unanswered" /><Empty>{refused}</Empty></>;
  const late = v.rows.filter((r) => r.late).length;
  return (
    <>
      <PageTitle title="Unanswered" sub={sla(v.sla_minutes)} />
      <Card title={`${v.rows.length} waiting${late ? `, ${late} late` : ''}`}>
        {v.rows.length === 0 ? <Empty>{COPY.unanswered.empty}</Empty> : (
          <Listed id="unanswered" filters={['Kind', 'State']} by={v.rows.map((r) => ({ Name: r.who, 'Waiting since': when(r.since), Kind: WAITS[r.kind]?.label ?? r.kind, State: r.late ? 'Late' : 'In time' }))}><ul className="divide-y divide-slate-100" data-testid="unanswered">
            {v.rows.map((r) => (
              <li key={`${r.kind}-${r.ref}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{r.who === r.phone ? phoneDisplay(r.who) : r.who} <span className="text-sm font-normal text-slate-700">· {WAITS[r.kind]?.label ?? r.kind} · since {when(r.since)}</span></p>
                  <p className="break-words text-sm text-slate-700">{r.preview}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-sm font-semibold ${r.late ? 'text-red-800' : 'text-slate-800'}`}>{wait(r.minutes)}</span>
                  {covered(r.phone) && CAN_CALL[r.kind] ? <Phone value={r.phone} kind={CAN_CALL[r.kind]!} id={r.ref} /> : r.phone && !covered(r.phone) ? <a href={`tel:${r.phone}`} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">Call</a> : null}
                  <Link href={r.url} className="inline-flex min-h-11 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900">{WAITS[r.kind]?.act ?? 'Open'}</Link>
                </div>
              </li>
            ))}
          </ul></Listed>
        )}
      </Card>
      <p className="mt-4 text-sm text-slate-700">{COPY.unanswered.line} <a className="font-semibold underline" href={`${env.hubPublicUrl}/unanswered`}>Open the hub</a></p>
    </>
  );
}
