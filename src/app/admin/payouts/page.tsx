import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { dollars } from '@/lib/money';
import { approvePayout, switchPayouts, verifyPayoutBank } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';

interface Data {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; company: string | null }>;
  waiting: Array<{ id: string; company: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean }>;
  failed: Array<{ id: string; reference: string; amount_cents: number; error: string | null }>;
  on: boolean;
}

// Subcontractor payouts through Airwallex (REQ-088). A company's bank account is verified here first (call the company and
// read back the last four digits); a payout Finance approves on Payouts is then sent after the hold. A payout approved before
// the bank was verified (or a tip share) is approved here. Without a verified bank account a payout is paid by hand (a To do).
export default async function AdminPayouts() {
  const me = await requireAdmin('/admin/payouts');
  const d = await door<Data>(me, 'admin_read', 'payout_approvals');
  return (
    <>
      <PageTitle title="Payouts to banks" sub="Verify a company's bank account, then payouts Finance approves go through Airwallex after the hold. Nothing is sent without an approval." />
      <div className="space-y-6">
        <Card title="Sending">
          <ActionForm action={switchPayouts} label={d.on ? 'Turn off' : 'Turn on'} tone="quiet" hidden={{ on: d.on ? 'false' : 'true' }}>
            <p className="text-sm">{d.on ? 'On: approved payouts are sent through Airwallex.' : 'Off: nothing is sent through Airwallex; every payout is paid by hand.'}</p>
          </ActionForm>
        </Card>
        <Card title={`Bank accounts to verify (${d.banks.length})`}>
          {d.banks.length === 0 ? <Empty>None waiting.</Empty> : <ul className="divide-y divide-slate-100 text-sm">{d.banks.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-words"><span className="font-semibold">{b.company ?? 'Company'}</span>: {b.holder}, institution {b.institution_no}, transit {b.transit_no}, account ending {b.last4}</span>
              <ActionForm action={verifyPayoutBank} label="Verified with the company" hidden={{ id: b.id }} /></li>))}</ul>}
        </Card>
        <Card title={`Payouts to approve (${d.waiting.length})`}>
          {d.waiting.length === 0 ? <Empty>None waiting.</Empty> : <ul className="divide-y divide-slate-100 text-sm">{d.waiting.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-words"><span className="font-semibold">{w.company ?? 'Payee'}</span>: {dollars(w.amount_cents)} for {w.reference} · goes {when(w.eligible_at)}</span>
              {w.bank_verified ? <ActionForm action={approvePayout} label="Approve" hidden={{ id: w.id }} /> : <span className="text-slate-700">No verified bank account: paid by hand</span>}</li>))}</ul>}
        </Card>
        {d.failed.length > 0 ? <Card title="Failed payouts"><ul className="space-y-1 text-sm">{d.failed.map((f) => <li key={f.id} className="break-words">{dollars(f.amount_cents)} for {f.reference}: {f.error ?? 'failed'}</li>)}</ul></Card> : null}
      </div>
    </>
  );
}
