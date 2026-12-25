import { P } from '@almash/kit/native-app/ui';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { Go, ListPage, useRead, when } from './parts';

// The site's /staff/disputes: every dispute with its deadline. A card dispute opens its case by itself; others are opened from the job.
interface Row { id: string; number: string; variant: string; reason: string; amount_cents: number | null; due_at: string | null; status: string; job_id: string; job_number: string }
export const KIND: Record<string, string> = { card: 'Card dispute', etransfer_cash: 'E-transfer or cash', small_claims: 'Small claims', payout: 'Payout dispute' };

function List() {
  const go = useGo();
  const r = useRead<Row[]>('disputes');
  const rows = r.data ?? [];
  return (
    <ListPage<Row> title="Disputes" sub="Each dispute has an evidence pack built from the job: the signed agreement, photos, the clock record, every charge with its evidence and the notices sent. Open a dispute from the job page."
      read={r} rows={rows} top={<P>{`Disputes (${rows.length})`}</P>} empty="No dispute. A card dispute from the payment processor appears here by itself." keyOf={(x) => x.id}
      render={(x) => <Go title={x.number} status={x.status} onPress={() => go('StaffDispute', { id: x.id })}
        detail={[KIND[x.variant] ?? x.variant, `job ${x.job_number}`, x.reason.replace(/_/g, ' '), x.amount_cents ? dollars(x.amount_cents) : null, x.due_at ? `due ${when(x.due_at)}` : 'no due date'].filter(Boolean).join(' · ')} />} />
  );
}
export const StaffDisputes = beside({ opens: ['StaffDispute'], title: 'Disputes', icon: 'quote', empty: 'Choose a dispute to see it here.' }, List);
