import { View } from 'react-native';
import { Button, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { words } from '../../api';
import { cad } from '../../api/admin';
import { longDay } from '../../api/staff';
import { ListPage, Pill } from '../staff/parts';
import { useGo } from '../../nav';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/invoices: every invoice, newest first. An unpaid one can be cancelled; a payment is recorded on
// the job in the staff portal, so it is in the ledger and the client gets a receipt.
interface Invoice { id: string; customer_email: string; amount_cad: number; status: string; due_date: string | null; number?: string | null; title?: string | null; bill_to?: string | null; job_id?: string | null; cleanguys_jobs: { job_number: string; service_type: string } | null }

export function AdminInvoices() {
  const go = useGo();
  const r = useAdminRead<{ rows: Invoice[]; copy: Copy }>('invoices'); const C = r.data?.copy ?? ({} as Copy); const cols = C.cols ?? {};
  return (
    <ListPage<Invoice> title={C.title ?? 'Invoices'} read={r} rows={r.data?.rows ?? []} keyOf={(i) => i.id} empty={C.empty ?? ''}
      render={(inv) => (
        <View style={{ gap: space.s }}>
          <P>{inv.cleanguys_jobs ? `${inv.cleanguys_jobs.job_number} · ${words(inv.cleanguys_jobs.service_type)}` : [inv.number, inv.bill_to, inv.title].filter(Boolean).join(' · ') || C.notSet}</P>
          <P quiet>{`${inv.customer_email} · ${cols.amount} ${cad(inv.amount_cad)} · ${cols.due} ${longDay(inv.due_date) || C.notSet}`}</P>
          <Pill value={inv.status} />
          {inv.cleanguys_jobs ? null : <Button kind="quiet" title="Open it" onPress={() => go('StaffInvoices', { on: inv.id })} />}
          {inv.cleanguys_jobs && inv.status !== 'paid' && inv.status !== 'void' ? <AdminForm name="invoiceStatus" label={C.cancel} kind="quiet" hidden={{ id: inv.id, status: 'void' }} onDone={r.reload} /> : null}
        </View>
      )} />
  );
}
