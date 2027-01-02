import { dollars } from '@/lib/money';
import { dateTo } from '@/lib/clock';

export interface Statement { id: string; number: string; month: string; status: string; company: string; opening_cents: number; earned_cents: number; tips_cents: number; paid_cents: number; closing_cents: number; uncollected_cents: number;
  pending: Array<{ label: string; cents: number; client_open: boolean }>; note: string | null; made_at: string; approved_at: string | null; lines: Array<{ kind: string; label: string; day: string; cents: number; client_open: boolean }> }
const signed = (c: number) => (c < 0 ? `minus ${dollars(-c)}` : dollars(c));
const row = 'flex justify-between gap-4 py-1.5';
/** One month of a crew company: what was carried in, each line once, what is carried on. The same for Finance and the company. */
export function StatementLines({ s }: { s: Statement }) {
  return (
    <div className="space-y-4 text-sm">
      <dl className="divide-y divide-slate-100" data-testid="statement-lines">
        <div className={row}><dt>Brought forward</dt><dd className="whitespace-nowrap">{signed(s.opening_cents)}</dd></div>
        {s.lines.map((l, i) => <div key={i} className={row}><dt>{dateTo(`${l.day}T12:00:00-05:00`)} · {l.label}{l.client_open ? <span className="block text-slate-700">The client has not paid CleanGuys for it yet</span> : null}</dt><dd className="whitespace-nowrap">{signed(l.cents)}</dd></div>)}
        <div className={`${row} font-bold`}><dt>Carried forward</dt><dd className="whitespace-nowrap">{signed(s.closing_cents)}</dd></div>
      </dl>
      {s.pending.length ? <div><p className="font-semibold">Finished and still being checked, not counted above</p><ul>{s.pending.map((p, i) => <li key={i} className={row}><span>{p.label}</span><span className="whitespace-nowrap">{dollars(p.cents)}</span></li>)}</ul></div> : null}
      {s.uncollected_cents > 0 ? <p>{dollars(s.uncollected_cents)} of this pay is for jobs the client has not paid CleanGuys for yet.</p> : null}
      {s.note ? <p>Note: {s.note}</p> : null}
    </div>
  );
}
