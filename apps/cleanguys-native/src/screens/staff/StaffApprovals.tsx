import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import { ActForm, Go, ListPage, Pill, useRead, when } from './parts';

// The site's /staff/approvals: refunds that wait. Above the Finance limit an Admin approves, never the one who asked;
// refunds owed after a cancellation Finance sends within the limit.
interface Ask { id: string; job_id: string | null; invoice_id?: string | null; job_number: string; amount_cents: number; reason: string; status: string; asked_by: string; mine: boolean; decided_by: string | null; created_at: string; error: string | null; by_hand: boolean }

export function StaffApprovals() {
  const go = useGo();
  const r = useRead<Ask[]>('approvals');
  const rows = r.data ?? [];
  return (
    <ListPage<Ask> title="Approvals" sub="Nobody approves a refund they asked for, or a large one for a price they lowered. The client is emailed when the refund is sent." read={r} rows={rows}
      top={<P quiet>{[`${rows.filter((x) => x.status === 'waiting').length} waiting`, rows.some((x) => x.status === 'approved') ? `${rows.filter((x) => x.status === 'approved').length} to check` : ''].filter(Boolean).join(', ')}</P>} empty="Nothing waits for approval." keyOf={(x) => x.id}
      render={(x) => (
        <View style={{ gap: space.s }}>
          <Go title={`${dollars(x.amount_cents)} on ${x.job_number}`} detail={[x.reason, `asked by ${x.asked_by}`, when(x.created_at), x.decided_by ? `decided by ${x.decided_by}` : null, x.status === 'approved' ? null : x.error].filter(Boolean).join(' · ')} onPress={() => (x.job_id ? go('StaffJob', { id: x.job_id }) : go('StaffInvoices', { on: x.invoice_id ?? '' }))} />
          {x.status === 'waiting' && !x.mine
            ? <ActForm name="decideRefund" label="Save" hidden={{ id: x.id, amount: (x.amount_cents / 100).toFixed(2) }} fields={[{ k: 'answer', label: 'Decision', type: 'select', options: [['approve', 'Approve and send'], ['decline', 'Decline']] }]} onDone={r.reload} />
            : x.status === 'approved'
            ? <><P quiet>No clear answer from the card company yet.</P><ActForm name="retryRefund" label="Check again" hidden={{ id: x.id }} fields={[]} onDone={r.reload} /></>
            : x.by_hand
            ? <><Pill value={x.status} /><P quiet>The card could not take it back. Send it by e-Transfer, then record it here.</P><ActForm name="sentByEtransfer" label={`I sent ${dollars(x.amount_cents)} by e-Transfer`} hidden={{ id: x.id }} fields={[]} onDone={r.reload} /></>
            : <Pill value={x.mine && x.status === 'waiting' ? 'waits for another person' : x.status} />}
        </View>
      )} />
  );
}
