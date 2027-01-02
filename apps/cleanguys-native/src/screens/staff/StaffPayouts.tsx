import { View } from 'react-native';
import { Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import { ActForm, Go, Page, Pill, Section, useMe, useRead, when } from './parts';

// The site's /staff/payouts: subcontractor payouts per finished job. Finance approve up to their limit, an Admin above
// it; approved payouts go after the hold days.
interface Row { id: string; job_id: string; job_number: string; company: string; fleet_id: string; gross_cents: number; payout_cents: number; kept_cents: number; rule: string; status: string; sent: boolean;
  eligible_at: string | null; note: string | null; created_at: string; decided_by: string | null; payouts_ready: boolean; blocked: string | null; commission: { cents: number; name: string; own: boolean } | null }
const RULE: Record<string, string> = { margin: 'standard margin', offer: 'offer payout', terms: 'its own pay terms', platform_fee: 'partner site, platform fee' };

export function StaffPayouts() {
  const go = useGo(); const me = useMe();
  const r = useRead<{ limit_cents: number; rows: Row[] }>('sub_payouts'); const d = r.data;
  const waiting = (d?.rows ?? []).filter((x) => x.status === 'waiting' || x.status === 'held');
  const done = (d?.rows ?? []).filter((x) => x.status !== 'waiting' && x.status !== 'held');
  return (
    <Page title="Payouts" sub={`Pay subcontractors for finished jobs. Finance approve up to ${dollars(d?.limit_cents ?? 0)}; an Admin approves above it. Nothing is approved while a problem or a major flag on the job is open.`} {...r}>
      <Section title={`${waiting.length} to decide`} i={0}>
        {waiting.length === 0 ? <Empty title="Nothing waiting." /> : waiting.map((x) => (
          <View key={x.id} style={{ gap: space.s, paddingBottom: space.m }}>
            <Go title={`${x.company} · ${x.job_number}`} onPress={() => go('StaffJob', { id: x.job_id })} detail={`pay ${dollars(x.payout_cents)} of ${dollars(x.gross_cents)} before tax, CleanGuys keeps ${dollars(x.kept_cents)} (${RULE[x.rule] ?? x.rule})`} />
            <Pill value={x.status} />
            {x.commission ? <P quiet>{`Commission of ${dollars(x.commission.cents)} for ${x.commission.name}`}</P> : null}
            {x.blocked ? <Note kind="bad">{x.blocked}</Note> : null}
            {!x.payouts_ready ? <P quiet>The company has not finished its payout account; it is sent once it does.</P> : null}
            {x.note ? <P quiet>Note: {x.note}</P> : null}
            {me?.role !== 'admin' && x.payout_cents > (d?.limit_cents ?? 0) ? <P>An Admin approves this one.</P> : x.blocked ? null : x.commission?.own ? <P>It earns your own commission, so another person approves it.</P> : <ActForm name="decidePayout" label={`Approve ${dollars(x.payout_cents)}`} hidden={{ id: x.id, decision: 'approve', cents: String(x.payout_cents), commission_cents: String(x.commission?.cents ?? 0) }} onDone={r.reload} />}
            {x.status === 'waiting' ? <ActForm name="decidePayout" label="Hold" kind="quiet" hidden={{ id: x.id, decision: 'hold' }} fields={[{ k: 'note', label: 'Why', max: 300 }]} onDone={r.reload} /> : null}
            {me?.role === 'admin' ? <ActForm name="decidePayout" label="Cancel" kind="quiet" hidden={{ id: x.id, decision: 'cancel' }} fields={[{ k: 'note', label: 'Why', max: 300 }]} onDone={r.reload} /> : null}
          </View>
        ))}
      </Section>
      <Section title="Decided" i={1}>
        {done.length === 0 ? <Empty title="None yet." /> : done.map((x) => <P key={x.id}>{[x.company, x.job_number, dollars(x.payout_cents), x.sent ? 'sent' : x.status.replace(/_/g, ' '), x.decided_by, !x.sent && x.eligible_at ? `goes ${when(x.eligible_at)}` : null].filter(Boolean).join(' · ')}</P>)}
      </Section>
    </Page>
  );
}
