'use client';
import { addExpense, sendExpense } from '@/server/actions/money';
import { OnceForm } from './OnceForm';

const input = 'mt-1 block min-h-11 max-w-full rounded-md border border-slate-300 bg-white px-2';
const Receipt = ({ needed }: { needed: boolean }) => <label className="text-sm font-semibold">Receipt (PDF, PNG or JPEG){needed ? '' : ', now or later'}<input type="file" name="receipt" required={needed} accept="application/pdf,image/png,image/jpeg" className="mt-1 block min-h-11 max-w-full py-2 font-normal" /></label>;
const Bill = ({ today }: { today: string }) => (<>
  <label className="text-sm font-semibold">Paid on<input type="date" name="spent_on" required max={today} defaultValue={today} className={input} /></label>
  <label className="text-sm font-semibold">Paid to<input name="vendor" required minLength={2} maxLength={120} className={input} /></label>
  <label className="text-sm font-semibold">Total with tax ($)<input name="amount" inputMode="decimal" required className={`${input} w-28`} /></label>
  <label className="text-sm font-semibold">GST/HST on the bill ($)<input name="tax" inputMode="decimal" className={`${input} w-28`} /></label></>);
/** Anybody on staff: their receipt goes to Finance, who books it. */
export const SendExpense = ({ requestKey, today }: { requestKey: string; today: string }) => (
  <OnceForm action={sendExpense} label="Send it to Finance" requestKey={requestKey}><Bill today={today} />
    <label className="text-sm font-semibold">What it was for<input name="memo" required minLength={3} maxLength={300} className={`${input} w-64`} /></label>
    <label className="text-sm font-semibold">Who paid<select name="paid_from" defaultValue="me" className={input}><option value="me">I did, pay me back</option><option value="1010">CleanGuys, from the bank</option><option value="1020">CleanGuys, in cash</option></select></label><Receipt needed />
  </OnceForm>);
/** Finance: one typed in goes straight into the books; their own pocket waits for another person. */
export const BookExpense = ({ requestKey, today, accounts, staff }: { requestKey: string; today: string; accounts: Array<{ code: string; name: string }>; staff: Array<{ id: string; name: string }> }) => (
  <OnceForm action={addExpense} label="Record the expense" requestKey={requestKey}><Bill today={today} />
    <label className="text-sm font-semibold">For<select name="account" required defaultValue="" className={input}><option value="" disabled>Choose</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
    <label className="text-sm font-semibold">Who paid<select name="paid_from" className={input}><option value="1010">CleanGuys, from the bank</option><option value="1020">CleanGuys, in cash</option><option value="1000">CleanGuys, card processor balance</option>{staff.map((s) => <option key={s.id} value={`staff:${s.id}`}>{s.name}, own money</option>)}</select></label>
    <label className="text-sm font-semibold">Comes back<select name="repeats" className={input}><option value="">One time</option><option value="month">Every month</option><option value="year">Every year</option></select></label>
    <label className="text-sm font-semibold">Note<input name="memo" maxLength={300} className={input} /></label><Receipt needed={false} />
  </OnceForm>);
