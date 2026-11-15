import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { docLabel, STEP_LABEL, subFile } from '@/features/subs/labels';
import { longDay } from '@/lib/money';
import { saveSubProfile, startSubAgreement, startSubPayouts, uploadSubDocument } from '@/server/actions/sub';
import { subCall, type SubHome } from '@/server/sub';

const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';
const done = (ok: boolean) => <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${ok ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>{ok ? 'Done' : 'To do'}</span>;

// Onboarding and the account: business details, services and areas, insurance and WSIB proof with their expiry,
// the payout account (set up with the payment provider, so no bank number is ever typed here) and the agreement.
export default async function Onboarding({ searchParams }: { searchParams: Promise<{ signed?: string }> }) {
  const [h, sp] = await Promise.all([subCall<SubHome>('sub_home'), searchParams]);
  const c = h.company;
  const approved = !['applied', 'pending'].includes(c.status);
  return (
    <>
      <PageTitle title="Your account" sub="Five steps to start taking jobs. Your documents and payout account stay current here." />
      {sp.signed ? <p role="status" className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Thank you, the agreement is signed.</p> : null}
      <ul className="mb-6 grid gap-2 text-sm sm:grid-cols-3" aria-label="Your steps">{Object.entries(h.steps).map(([k, ok]) => <li key={k} className="rounded-lg border border-slate-200 bg-white p-3">{STEP_LABEL[k] ?? k}{done(ok)}</li>)}</ul>
      <div className="space-y-6">
        <Card title="Business details, services and areas">
          <ActionForm action={saveSubProfile} label="Save the details">
            <div className="grid w-full gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Legal business name<input name="legal_name" defaultValue={c.legal_name ?? ''} required maxLength={160} className={input} /></label>
              <label className="text-sm font-semibold">Contact person<input name="contact_name" defaultValue={c.contact_name ?? ''} required maxLength={120} autoComplete="name" className={input} /></label>
              <label className="text-sm font-semibold">Business number (optional)<input name="business_number" defaultValue={c.business_number ?? ''} maxLength={20} placeholder="123456789RT0001" className={input} /></label>
              <label className="text-sm font-semibold">Phone<input name="phone" type="tel" defaultValue={c.phone ?? ''} required autoComplete="tel" className={input} /></label>
              <label className="text-sm font-semibold sm:col-span-2">Business address<input name="address" defaultValue={c.address ?? ''} required maxLength={200} autoComplete="street-address" className={input} /></label>
              <label className="text-sm font-semibold">City<input name="city" defaultValue={c.city ?? ''} required maxLength={80} className={input} /></label>
              <label className="text-sm font-semibold">Postal code<input name="postal" defaultValue={c.postal ?? ''} maxLength={10} autoComplete="postal-code" className={input} /></label>
            </div>
            <fieldset className="w-full"><legend className="text-sm font-semibold">Services you do</legend>
              <div className="mt-1 grid gap-1 sm:grid-cols-3">{h.options.services.map((s) => <label key={s.slug} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="services" value={s.slug} defaultChecked={c.services.includes(s.slug)} className="h-5 w-5" />{s.name}</label>)}</div></fieldset>
            <fieldset className="w-full"><legend className="text-sm font-semibold">Areas you work in</legend>
              <div className="mt-1 grid gap-1 sm:grid-cols-3">{h.options.areas.map((a) => <label key={a.slug} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="areas" value={a.slug} defaultChecked={c.areas.includes(a.slug)} className="h-5 w-5" />{a.name}</label>)}</div></fieldset>
          </ActionForm>
        </Card>
        <Card title="Insurance and WSIB proof">
          <p className="mb-3 text-sm text-slate-700">Upload a photo or PDF of your liability insurance certificate and your WSIB clearance certificate, with the date each one expires. Dispatch check them within one business day. We remind you before they expire.</p>
          {h.documents.length ? <ul className="mb-4 space-y-1 text-sm">{h.documents.map((d) => <li key={d.id}>{docLabel(d.kind)} · expires {longDay(d.expires_on)} · <Pill value={d.status} />{d.note ? ` · ${d.note}` : ''}{d.key ? <> · <a className="underline" href={subFile(d.key)}>Open</a></> : null}</li>)}</ul> : <Empty>Nothing uploaded yet.</Empty>}
          {approved ? (['insurance', 'wsib'] as const).map((k) => (
            <div key={k} className="mt-4"><ActionForm action={uploadSubDocument} label={k === 'wsib' ? 'Upload the WSIB proof' : 'Upload the insurance proof'} hidden={{ kind: k }}>
              <label className="text-sm font-semibold">{docLabel(k)} file<input name="file" type="file" accept="image/jpeg,image/png,application/pdf" required className={input} /></label>
              <label className="text-sm font-semibold">Expires on<input name="expires_on" type="date" required className={input} /></label>
            </ActionForm></div>)) : <p className="mt-3 text-sm">Uploads open once your application is approved.</p>}
        </Card>
        <Card title="Payout account">
          <p className="mb-3 text-sm text-slate-700">Payouts go straight to your bank through our payment provider. You enter your bank details on the provider's own secure page; they never pass through this site and are never stored here.</p>
          {h.payouts_account?.payouts_enabled ? <p className="text-sm font-semibold text-emerald-800" role="status">Your payout account is ready.</p> : approved ? (
            <ActionForm action={startSubPayouts} label={h.payouts_account ? 'Finish your payout account' : 'Set up your payout account'} />) : <p className="text-sm">This opens once your application is approved.</p>}
          {h.payouts_account && !h.payouts_account.payouts_enabled && h.payouts_account.currently_due.length ? <p className="mt-2 text-sm text-slate-700">Still needed by the provider: {h.payouts_account.currently_due.length} item{h.payouts_account.currently_due.length === 1 ? '' : 's'}.</p> : null}
        </Card>
        <Card title="Subcontractor agreement">
          {c.agreement_signed_at ? <p className="text-sm font-semibold text-emerald-800">Signed. A copy is kept with your account.</p> : approved ? (
            <><p className="mb-3 text-sm text-slate-700">Read and sign the agreement online. It is made out to your legal business name, so save your details first.</p><ActionForm action={startSubAgreement} label="Read and sign the agreement" /></>) : <p className="text-sm">This opens once your application is approved.</p>}
        </Card>
      </div>
    </>
  );
}
