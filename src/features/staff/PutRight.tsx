import { ActionForm } from './ActionForm';
import { Anyway } from './pay-fields';
import { fixPayment } from '@/server/actions/staff';

const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
/** A payment by hand, put right: on its job, or on Payments when it is on a quote that has no job. There, and on an invoice to anyone, it can also be given back. */
export function PutRight({ p, job }: { p: { id: string; from_bank: boolean }; job?: string }) {
  return (
    <details data-testid="put-right"><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline">Put it right</summary>
      <p className="mb-2 text-slate-700">No money moves. The payment stays in the history, and the client gets one email.</p>
      <ActionForm action={fixPayment} label="Put it right" tone="quiet" hidden={{ payment_id: p.id, ...(job ? { job_id: job } : {}) }}>
        <label className="text-sm font-semibold">What to do<select name="do" required defaultValue="" className={input}><option value="" disabled>Choose</option><option value="move">Move it to another number</option><option value="split">Split it: part belongs to another number</option>{job ? null : <option value="gave_back">I gave it back to the client</option>}{p.from_bank ? null : <option value="amount">Change the amount</option>}<option value="take_back">Take it back: the money did not come in</option></select></label>
        <label className="text-sm font-semibold">It belongs to (to move or split it)<input name="to" maxLength={40} autoComplete="off" placeholder="Job, invoice or quote" className={`${input} w-52`} /></label>
        <label className="text-sm font-semibold">{p.from_bank ? 'Part that moves ($, only to split it)' : 'Right amount, or the part that moves ($)'}<input name="amount" inputMode="decimal" className={`${input} w-32`} /></label>
        <label className="text-sm font-semibold">Why<input name="reason" required minLength={5} maxLength={300} className={`${input} w-64`} /></label>
        <Anyway />
      </ActionForm></details>
  );
}
