import { ActionForm } from '@/features/staff/ActionForm';
import { Card, when } from '@/features/staff/ui';
import { savePayTerms } from '@/server/actions/subs-staff';
import { commissionLine, PAY, PAY_KINDS, payForm, payNow, TIERS, type PayTerms } from './program';

const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';

/** What a crew company is paid. Dispatch, Finance and Sales read it; an Admin sets it, before or after the company is approved. */
export function PayTermsCard({ id, t, admin }: { id: string; t: PayTerms; admin: boolean }) {
  const v = payForm(t); // a list is keyed by its value: after a save it shows what was saved, not what it opened with
  return (
    <Card title={PAY.title}>
      <ul className="space-y-1 text-sm" data-testid="pay-terms">{t.words.map((w) => <li key={w}>{w}</li>)}{payNow(t) ? <li className="font-semibold">{payNow(t)}</li> : null}{commissionLine(t) ? <li>{commissionLine(t)}</li> : null}</ul>
      {t.set_at ? <p className="mt-2 text-sm text-slate-700">Set {when(t.set_at)}{t.set_by ? ` by ${t.set_by}` : ''}.{t.note ? ` ${t.note}` : ''}</p> : null}
      {admin ? (
        <details className="mt-2"><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-800 underline">{PAY.change}</summary>
          <p className="mb-3 text-sm text-slate-700">{PAY.hint}</p>
          <ActionForm action={savePayTerms} label={PAY.save} hidden={{ id }}>
            <label className="w-full text-sm font-semibold">{PAY.title}<select key={v.kind} name="kind" defaultValue={v.kind} className={input}>{PAY_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="w-full text-sm font-semibold">{PAY.value}<input name="value" inputMode="decimal" defaultValue={v.value} maxLength={20} className={input} /></label>
            <fieldset className="w-full"><legend className="text-sm font-semibold">{PAY.tiers}</legend>{TIERS.map((n) => (
              <div key={n} className="mt-2 grid grid-cols-2 gap-2"><label className="text-sm">{PAY.tier(n)}<input name={`from_${n}`} inputMode="numeric" defaultValue={v[`from_${n}`]} maxLength={4} className={input} /></label>
                <label className="text-sm">{PAY.tierPay}<input name={`pay_${n}`} inputMode="decimal" defaultValue={v[`pay_${n}`]} maxLength={20} className={input} /></label></div>))}</fieldset>
            <label className="w-full text-sm font-semibold">{PAY.siteFee}<input name="site_fee" inputMode="decimal" defaultValue={v.site_fee} maxLength={8} className={input} /></label>
            <label className="w-full text-sm font-semibold">{PAY.broughtBy}<select key={v.brought_by} name="brought_by" defaultValue={v.brought_by} className={input}><option value="">{PAY.nobody}</option>{(t.staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="w-full text-sm font-semibold">{PAY.commission}<input name="commission" inputMode="decimal" defaultValue={v.commission} maxLength={8} className={input} /></label>
            <label className="w-full text-sm font-semibold">{PAY.until}<input type="date" name="commission_until" defaultValue={v.commission_until} className={input} /></label>
            <label className="w-full text-sm font-semibold">{PAY.note}<input name="note" defaultValue={v.note} maxLength={500} className={input} /></label>
            <label className="flex min-h-11 w-full items-center gap-2 text-sm"><input type="checkbox" name="tell" value="true" className="h-5 w-5" />{PAY.tell}</label>
          </ActionForm></details>) : null}
      {t.before.length ? <details className="mt-2"><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-teal-800 underline">{PAY.before}</summary><ul className="space-y-2 text-sm">{t.before.map((b) => <li key={b.at}>{when(b.at)}{b.by ? `, ${b.by}` : ''}: {b.words.join(' ')}</li>)}</ul></details> : null}
    </Card>
  );
}
