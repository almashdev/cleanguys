import { AddressInput } from '@/features/forms/AddressInput';
import { ActionForm } from '@/features/staff/ActionForm';
import { AGAIN } from '@/features/agreements/model';
import { COPY } from '@/features/subs/copy';
import { CREW_NOTICE_COPY, type NoticeChoice } from '@/features/notices/choices';
import { NoticeCard } from '@/features/notices/NoticeCard';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { docLabel, STEP_LABEL, subFile } from '@/features/subs/labels';
import { SaveWithPhotos } from '@/features/uploads/parts';
import { longDay } from '@/lib/money';
import { deleteSubAccount, saveSubBank, saveSubNotices, saveSubProfile, startSubAgreement } from '@/server/actions/sub';
import { subCall, type SubHome } from '@/server/sub';
import { phoneDisplay } from '@/server/facts';

const input = 'mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2';
const done = (ok: boolean) => <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${ok ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>{ok ? 'Done' : 'To do'}</span>;

// Onboarding and the account: business details, services and areas, insurance and WSIB proof with their expiry,
// the bank account for payouts (kept encrypted, verified by an Admin before Airwallex pays it) and the agreement.
export default async function Onboarding({ searchParams }: { searchParams: Promise<{ signed?: string }> }) {
  const [h, sp, bank, notices] = await Promise.all([subCall<SubHome>('sub_home'), searchParams, subCall<{ holder: string; last4: string; verified: boolean } | null>('sub_bank'), subCall<NoticeChoice[]>('crew_notices')]);
  const c = h.company;
  const approved = !['applied', 'pending'].includes(c.status);
  return (
    <>
      <PageTitle title={COPY.account.title} sub={COPY.account.sub} />
      {sp.signed ? <p role="status" className="mb-4 rounded-md bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{COPY.account.signed}</p> : null}
      <ul className="mb-6 grid gap-2 text-sm sm:grid-cols-3" aria-label="Your steps">{Object.entries(h.steps).map(([k, ok]) => <li key={k} className="rounded-lg border border-slate-200 bg-white p-3">{STEP_LABEL[k] ?? k}{done(ok)}</li>)}</ul>
      {h.call ? <p className="mb-6 text-sm" data-testid="sub-call">{h.call.when ? <>We call you on {h.call.when} <a href={h.call.url} className="font-semibold underline">Move or cancel the call</a></> : <>Questions about joining? <a href={h.call.url} className="font-semibold underline">Book a call</a> and we call you at a time you choose.</>}</p> : null}
      <div className="space-y-6">
        <Card title="Business details, services and areas">
          <ActionForm action={saveSubProfile} label="Save the details">
            <div className="grid w-full gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">Legal business name<input name="legal_name" defaultValue={c.legal_name ?? ''} required maxLength={160} className={input} /></label>
              <label className="text-sm font-semibold">Contact person<input name="contact_name" defaultValue={c.contact_name ?? ''} required maxLength={120} autoComplete="name" className={input} /></label>
              <label className="text-sm font-semibold">Business number (optional)<input name="business_number" defaultValue={c.business_number ?? ''} maxLength={20} placeholder="123456789RT0001" className={input} /></label>
              <label className="text-sm font-semibold">Phone<input name="phone" type="tel" defaultValue={phoneDisplay(c.phone ?? '')} required autoComplete="tel" className={input} /></label>
              <label className="text-sm font-semibold sm:col-span-2">Business address<AddressInput label="Business address" defaultValue={c.address ?? ''} required maxLength={200} className={input} /></label>
              <label className="text-sm font-semibold">City<input name="city" defaultValue={c.city ?? ''} required maxLength={80} className={input} /></label>
              <label className="text-sm font-semibold">Postal code<input name="postal" defaultValue={c.postal ?? ''} maxLength={10} autoComplete="postal-code" className={input} /></label>
            </div>
            <fieldset className="w-full"><legend className="text-sm font-semibold">Services you do</legend>
              <div className="mt-1 grid gap-1 sm:grid-cols-3">{h.options.services.map((s) => <label key={s.slug} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="services" value={s.slug} defaultChecked={c.services.includes(s.slug)} className="h-5 w-5" />{s.name}</label>)}</div></fieldset>
            <fieldset className="w-full"><legend className="text-sm font-semibold">Areas you work in</legend>
              <div className="mt-1 grid gap-1 sm:grid-cols-3">{h.options.areas.map((a) => <label key={a.slug} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="areas" value={a.slug} defaultChecked={c.areas.includes(a.slug)} className="h-5 w-5" />{a.name}</label>)}</div></fieldset>
          </ActionForm>
        </Card>
        <Card title={COPY.account.docsTitle}>
          <p className="mb-3 text-sm text-slate-700">{COPY.account.docsText}</p>
          {h.documents.length ? <ul className="mb-4 space-y-1 text-sm">{h.documents.map((d) => <li key={d.id}>{docLabel(d.kind)} · expires {longDay(d.expires_on)} · <Pill value={d.status} />{d.note ? ` · ${d.note}` : ''}{d.key ? <> · <a className="underline" href={subFile(d.key)}>Open</a></> : null}</li>)}</ul> : <Empty>{COPY.account.docsEmpty}</Empty>}
          {approved ? (['insurance', 'wsib'] as const).map((k) => (
            <div key={k} className="mt-6"><SaveWithPhotos side="crew" save="document" place="crew-document" target={c.id} kind={k} fields={{ kind: k }} href="/subcontractor/onboarding" title={docLabel(k)} keep={false}
              label={k === 'wsib' ? 'Upload the WSIB proof' : 'Upload the insurance proof'} need="Choose a file first."
              picker={{ label: `${docLabel(k)} file`, hint: 'A PDF or a photo. Stay on the site until it is sent: this paper is not kept on your device.', max: 1, accept: 'image/*,application/pdf', choose: 'Choose a file', testId: `${k}-file` }}>
              <label className="block text-sm font-semibold sm:w-56">Expires on<input name="expires_on" type="date" required className={input} /></label>
            </SaveWithPhotos></div>)) : <p className="mt-3 text-sm">{COPY.account.docsClosed}</p>}
        </Card>
        <Card title={COPY.account.bankTitle}>
          <p className="mb-3 text-sm text-slate-700">{COPY.account.bank(bank)}</p>
          {approved ? (
            <ActionForm action={saveSubBank} label={bank ? 'Replace the bank account' : 'Save the bank account'}>
              <div className="grid w-full gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold sm:col-span-2">Name on the account<input name="holder" required minLength={2} maxLength={120} autoComplete="organization" className={input} /></label>
                <label className="text-sm font-semibold">Institution number (3 digits)<input name="institution_no" required inputMode="numeric" pattern="\d{3}" className={input} /></label>
                <label className="text-sm font-semibold">Transit number (5 digits)<input name="transit_no" required inputMode="numeric" pattern="\d{5}" className={input} /></label>
                <label className="text-sm font-semibold sm:col-span-2">Account number (7 to 12 digits)<input name="account_no" required inputMode="numeric" pattern="[0-9 \-]{7,16}" autoComplete="off" className={input} /></label>
              </div>
            </ActionForm>) : <p className="text-sm">{COPY.account.bankClosed}</p>}
          <p className="mt-3 text-sm text-slate-600">{COPY.account.bankNote}</p>
        </Card>
        {h.pay_terms ? <Card title={COPY.account.payTitle}><ul className="space-y-1 text-sm" data-testid="my-pay-terms">{h.pay_terms.words.map((w) => <li key={w}>{w}</li>)}{h.pay_terms.done !== null ? <li>{COPY.account.paySoFar(h.pay_terms.done, h.pay_terms.days)}</li> : null}</ul></Card> : null}
        <Card title={COPY.account.deleteTitle}>
          <p className="mb-3 text-sm text-slate-700">{COPY.account.deleteText}</p>
          <ActionForm action={deleteSubAccount} label={COPY.account.deleteTitle}><label className="block w-full text-sm font-semibold sm:w-56">{COPY.account.deleteConfirm}<input name="confirm" autoComplete="off" className={input} /></label></ActionForm>
        </Card>
        <Card title={COPY.account.agreementTitle}>
          {h.sign_again ? <><p className="mb-3 text-sm">{AGAIN.homeText(h.sign_again)}</p><p className="mb-3 text-sm text-slate-700">{AGAIN.homeStays}</p><ActionForm action={startSubAgreement} label={AGAIN.button} /></> : c.agreement_signed_at ? <p className="text-sm font-semibold text-emerald-800">{COPY.account.agreementSigned}</p> : approved ? (
            <><p className="mb-3 text-sm text-slate-700">{COPY.account.agreementText}</p><ActionForm action={startSubAgreement} label="Read and sign the agreement" /></>) : <p className="text-sm">This opens once your application is approved.</p>}
        </Card>
        <NoticeCard choices={notices} copy={CREW_NOTICE_COPY} action={saveSubNotices} />
      </div>
    </>
  );
}
