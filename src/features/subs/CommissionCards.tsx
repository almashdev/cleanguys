import { Listed } from '@almash/kit/list/listed';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, when } from '@/features/staff/ui';
import { dollars } from '@/lib/money';
import { markCommissionPaid } from '@/server/actions/subs-staff';
import { COMMISSION as C, type Commission, type CommissionRow } from './program';

const Rows = ({ id, rows, who }: { id: string; rows: CommissionRow[]; who?: boolean }) => (
  <Listed id={id} filters={['State']} by={rows.map((r) => ({ Job: r.job_number, Added: when(r.at), State: C.state(r) }))}><ul className="space-y-1 text-sm" data-testid={id}>{rows.map((r) => <li key={r.id}>{who ? `${r.who} · ` : ''}{r.job_number} · {r.company} · {dollars(r.cents)} ({r.bps / 100} percent) · {when(r.at)} · {C.state(r)}</li>)}</ul></Listed>);

/** The commission of who brought a crew company (0260): each person's own, and for Finance and Admin what is owed. Nothing shows while it is off and empty. */
export function CommissionCards({ c }: { c: Commission }) {
  if (!c.on && !c.mine.length && !c.all?.length) return null;
  return (<>
    <Card title={`${C.mine} (owed to you ${dollars(c.mine_owed_cents)})`}>{c.mine.length ? <Rows id="my-commission" rows={c.mine} /> : <Empty>{C.none}</Empty>}</Card>
    {c.owed?.length ? <Card title={C.owed}><ul className="space-y-3 text-sm">{c.owed.map((o) => (
      <li key={o.staff_id} className="flex flex-wrap items-center gap-3"><span>{o.name} · {dollars(o.cents)}</span>{o.own ? <span>{C.ownPaid}</span> : o.cents > 0 ? <ActionForm action={markCommissionPaid} label="Paid with pay" tone="quiet" hidden={{ staff_id: o.staff_id, cents: String(o.cents) }} /> : <span>goes off the next pay</span>}</li>))}</ul></Card> : null}
    {c.all?.length ? <Card title={C.all}><Rows id="all-commission" rows={c.all} who /></Card> : null}
  </>);
}
