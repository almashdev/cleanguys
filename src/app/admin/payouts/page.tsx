import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door } from '@/lib/db';
import { dollars } from '@/lib/money';
import { approvePayout, cancelPayout, releasePayout, switchPayouts, verifyPayoutBank } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';
import { ADMIN_COPY } from '@/features/admin/copy';
import { stuckPayout, type StuckPayout } from '@/features/admin/payouts';

const C = ADMIN_COPY.payouts;
const input = 'mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2 w-56 max-w-full';

interface Data {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; company: string | null }>;
  waiting: Array<{ id: string; company: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean }>;
  failed: StuckPayout[];
  on: boolean;
}

const Tick = ({ label }: { label: string | null }) => (label ? <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="checked" required className="h-5 w-5 shrink-0" /><span className="min-w-0 break-all">{label}</span></label> : null);

// Subcontractor payouts through Airwallex (REQ-088). A company's bank account is verified here first (call the company and
// read back the last four digits); a payout Finance approves on Payouts is then sent after the hold. A payout approved before
// the bank was verified (or a tip share) is approved here. Without a verified bank account a payout is paid by hand (a To do).
// One that did not go is released (it waits for an approval again) or cancelled.
export default async function AdminPayouts() {
  const me = await requireAdmin('/admin/payouts');
  const d = await door<Data>(me, 'admin_read', 'payout_approvals');
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="space-y-6">
        <Card title={C.sending}>
          <ActionForm action={switchPayouts} label={d.on ? C.turnOff : C.turnOn} tone="quiet" hidden={{ on: d.on ? 'false' : 'true' }}>
            <p className="text-sm">{d.on ? C.on : C.off}</p>
          </ActionForm>
        </Card>
        <Card title={`${C.banks} (${d.banks.length})`}>
          {d.banks.length === 0 ? <Empty>{C.none}</Empty> : <Listed id="payout-banks" by={d.banks.map((b) => ({ Company: b.company ?? b.holder }))}><ul className="divide-y divide-slate-100 text-sm">{d.banks.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-words"><span className="font-semibold">{b.company ?? C.company}</span>: {b.holder}, institution {b.institution_no}, transit {b.transit_no}, account ending {b.last4}</span>
              <ActionForm action={verifyPayoutBank} label={C.verify} hidden={{ id: b.id }} /></li>))}</ul></Listed>}
        </Card>
        <Card title={`${C.approveTitle} (${d.waiting.length})`}>
          {d.waiting.length === 0 ? <Empty>{C.none}</Empty> : <Listed id="payout-approvals" filters={['Bank']} by={d.waiting.map((w) => ({ Company: w.company, Bank: w.bank_verified ? 'Verified' : 'Not verified' }))}><ul className="divide-y divide-slate-100 text-sm">{d.waiting.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-words"><span className="font-semibold">{w.company ?? C.payee}</span>: {dollars(w.amount_cents)} for {w.reference} · goes {when(w.eligible_at)}</span>
              {w.bank_verified ? <ActionForm action={approvePayout} label={C.approve} hidden={{ id: w.id }} /> : <span className="text-slate-700">{C.byHand}</span>}</li>))}</ul></Listed>}
        </Card>
        {d.failed.length > 0 ? <Card title={C.failed}><Listed id="payouts-stuck" by={d.failed.map((f) => ({ Payout: stuckPayout(f).line }))}><ul className="divide-y divide-slate-100 text-sm" data-testid="payouts-stuck">{d.failed.map(stuckPayout).map((f) => (
          <li key={f.id} className="space-y-3 py-3">
            <p className="break-words">{f.line}</p>
            {f.release ? <ActionForm action={releasePayout} label={C.release} hidden={{ id: f.id }}><Tick label={f.releaseTick} /></ActionForm> : null}
            <ActionForm action={cancelPayout} label={C.cancel} tone="quiet" hidden={{ id: f.id }}>
              <label className="text-sm font-semibold">{C.why}<input name="reason" required maxLength={300} className={input} /></label><Tick label={f.cancelTick} />
            </ActionForm></li>))}</ul></Listed></Card> : null}
      </div>
    </>
  );
}
