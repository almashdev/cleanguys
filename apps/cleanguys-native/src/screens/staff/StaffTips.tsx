import { useState } from 'react';
import { View } from 'react-native';
import { Button, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import { ActForm, Go, Page, Section, useMe, useRead, when } from './parts';

// The site's /staff/tips: each person's own share (sold jobs), and for Finance and Admin every tip with its split, what
// is owed to staff (paid with pay) and, for an Admin, a new split while nothing of it is paid out.
interface Share { kind: string; who: string; staff_id: string | null; fleet_id: string | null; cents: number; paid: boolean }
interface Earned { id: string; job_number: string; company: string; who: string | null; cents: number; bps: number; at: string; state: string }
interface Tips {
  mine: Array<{ number: string; job_number: string; cents: number; paid_at: string | null; at: string }>; mine_owed_cents: number;
  all: Array<{ id: string; number: string; job_id: string; job_number: string; amount_cents: number; source: string; paid_at: string; overridden: boolean; shares: Share[] }> | null;
  /** What people earn on crew companies they brought; none while it is off and empty. */ commission?: { copy: Record<'mine' | 'owed' | 'all' | 'none' | 'ownPaid', string>; mine: Earned[]; mine_owed_cents: number; all: Earned[] | null; owed: Array<{ staff_id: string; name: string; cents: number; own: boolean }> | null } | null;
  owed: Array<{ staff_id: string; name: string; cents: number }> | null; staff: Array<{ id: string; name: string }> | null;
}
const SOURCE: Record<string, string> = { checkout: 'at checkout', completion: 'on the job page', link: 'from the email or text', cash: 'cash', etransfer: 'e-transfer' };
const earned = (r: Earned, who = false) => `${who && r.who ? `${r.who} · ` : ''}${r.job_number} · ${r.company} · ${dollars(r.cents)} (${r.bps / 100} percent) · ${when(r.at)} · ${r.state}`;
const amt = (s: Share | undefined) => ((s?.cents ?? 0) / 100).toFixed(2);

function Split({ x, staff, done }: { x: NonNullable<Tips['all']>[number]; staff: NonNullable<Tips['staff']>; done: () => void }) {
  const [open, setOpen] = useState(false);
  const of = (k: string) => x.shares.find((s) => s.kind === k);
  if (!open) return <Button kind="quiet" title="Change the split" onPress={() => setOpen(true)} />;
  return (
    <ActForm name="overrideTip" label="Save the split" kind="quiet" hidden={{ id: x.id, crew_id: of('crew')?.fleet_id ?? '' }} onDone={done} fields={[
      ...(of('crew') ? [{ k: 'crew', label: 'Crew ($)', type: 'money' as const, init: amt(of('crew')) }] : []),
      { k: 'sales_id', label: 'Salesperson', type: 'select', options: [['', 'None'], ...staff.map((s) => [s.id, s.name] as const)], init: of('sales')?.staff_id ?? '' },
      { k: 'sales', label: 'Salesperson ($)', type: 'money', init: amt(of('sales')) },
      { k: 'company', label: 'CleanGuys keeps ($)', type: 'money', init: amt(of('company')) }]} />
  );
}

export function StaffTips() {
  const go = useGo(); const me = useMe();
  const r = useRead<Tips>('tips'); const t = r.data; const k = t?.commission;
  return (
    <Page title="Tips" sub="Each tip is split between the salesperson and the crew that did the job. A job that came in directly keeps the sales half with CleanGuys. Crews are paid their share on its own payout; staff with pay." {...r}>
      {t ? <>
        <Section title={`Your tips (owed to you ${dollars(t.mine_owed_cents)})`} i={0}>
          {t.mine.length === 0 ? <Empty title="No tip on a job you sold yet." /> : t.mine.map((m) => <P key={m.number}>{`${m.job_number} · ${dollars(m.cents)} · ${when(m.at)} · ${m.paid_at ? 'paid with pay' : 'owed'}`}</P>)}
        </Section>
        {t.owed ? <Section title="Owed to staff" i={1}>
          {t.owed.length === 0 ? <Empty title="Nothing owed to staff." /> : t.owed.map((o) => (
            <View key={o.staff_id} style={{ gap: space.s }}><P>{`${o.name} · ${dollars(o.cents)}`}</P>
              {me?.role === 'admin' || me?.role === 'finance' ? <ActForm name="markTipsPaid" label="Paid with pay" kind="quiet" hidden={{ staff_id: o.staff_id }} onDone={r.reload} /> : null}</View>))}
        </Section> : null}
        {t.all ? <Section title={`Every tip (${t.all.length})`} i={2}>
          {t.all.length === 0 ? <Empty title="No tip yet." /> : t.all.map((x) => (
            <View key={x.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <Go title={`${x.job_number} · ${dollars(x.amount_cents)} ${SOURCE[x.source] ?? x.source}`} detail={`${when(x.paid_at)}${x.overridden ? ' · split changed by an Admin' : ''}`} onPress={() => go('StaffJob', { id: x.job_id })} />
              <P quiet>{x.shares.map((s) => `${s.who} ${dollars(s.cents)}${s.paid ? ' (paid)' : ''}`).join(' · ')}</P>
              {me?.role === 'admin' && !x.shares.some((s) => s.paid) ? <Split x={x} staff={t.staff ?? []} done={r.reload} /> : null}
            </View>))}
        </Section> : null}
        {k ? <Section title={`${k.copy.mine} (owed to you ${dollars(k.mine_owed_cents)})`} i={3}>{k.mine.length === 0 ? <Empty title={k.copy.none} /> : k.mine.map((x) => <P key={x.id}>{earned(x)}</P>)}</Section> : null}
        {k?.owed?.length ? <Section title={k.copy.owed} i={4}>{k.owed.map((o) => (
          <View key={o.staff_id} style={{ gap: space.s }}><P>{`${o.name} · ${dollars(o.cents)}`}</P>
            {o.own ? <P quiet>{k.copy.ownPaid}</P> : o.cents > 0 ? <ActForm name="markCommissionPaid" label="Paid with pay" kind="quiet" hidden={{ staff_id: o.staff_id, cents: String(o.cents) }} onDone={r.reload} /> : <P quiet>Goes off the next pay.</P>}</View>))}</Section> : null}
        {k?.all?.length ? <Section title={k.copy.all} i={5}>{k.all.map((x) => <P key={x.id}>{earned(x, true)}</P>)}</Section> : null}
      </> : null}
    </Page>
  );
}
