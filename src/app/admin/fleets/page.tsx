import Link from 'next/link';
import { ADMIN_COPY } from '@/features/admin/copy';
import { deskInput, Fact } from '@/features/admin/desk-ui';
import { adminFleets } from '@/features/admin/legacy';
import { areaWord, plainWord } from '@/features/admin/words';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door } from '@/lib/db';
import { longDay } from '@/lib/money';
import { saveDeskFee } from '@/server/actions/admin-desk';
import { announceTerms, cancelTerms } from '@/server/actions/staff';
import { makeDemoCode, seeAccount, stopDemoCode } from '@/server/actions/view-as';
import { decideApplication, setSubStatus } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';
import { dateTo } from '@/lib/clock';
import { phoneDisplay } from '@/server/facts';

const C = ADMIN_COPY.fleets, D = ADMIN_COPY.demo;
interface DemoCode { id: string; made_at: string; ends_at: string; used_at: string | null; by: string | null }
interface Terms { first_day: string; rows: Array<{ id: string; title: string; detail: string; effective_on: string; by: string | null; cancelled: boolean; open: boolean }> }

export default async function AdminFleetsPage() {
  const me = await requireAdmin('/admin/fleets');
  const [{ fleets, applications }, terms, codes] = await Promise.all([adminFleets(me), door<Terms>(me, 'admin_read', 'sub_terms'), door<DemoCode[]>(me, 'admin_read', 'crew_demo_codes')]);
  const crews = fleets.filter((f) => f.status !== 'applied' && f.status !== 'pending');
  return (
    <>
      <PageTitle title={C.title} sub={C.sub} />
      <div className="space-y-6">
        <Card title={C.applicationsTab}>
          {applications.length ? (
            <Listed id="desk-applications" by={applications.map((a) => ({ Company: a.business_name, Applied: dateTo(a.created_at) }))}><ul className="divide-y divide-slate-200" data-testid="desk-applications">{applications.map((a) => (
              <li key={a.id} className="space-y-4 py-4 first:pt-0 last:pb-0">
                <div className="text-sm">
                  <h3 className="text-base font-bold text-slate-900">{a.business_name}</h3>
                  <p className="break-words"><a href={`mailto:${a.contact_email}`} className="underline">{a.contact_email}</a>{a.contact_phone ? <> · <a href={`tel:${a.contact_phone}`} className="whitespace-nowrap underline">{phoneDisplay(a.contact_phone)}</a></> : null}</p>
                  {a.services_offered?.length ? <p className="mt-1 text-slate-700">{C.services}: {a.services_offered.map(plainWord).join(', ')}</p> : null}
                  {a.service_areas?.length ? <p className="text-slate-700">{C.areas}: {a.service_areas.map(areaWord).join(', ')}</p> : null}
                  {a.years_experience !== null ? <p className="text-slate-700">{a.years_experience} {C.experience}</p> : null}
                </div>
                <ActionForm action={decideApplication} label={C.approveApplication} hidden={{ id: a.id, decision: 'approve' }} />
                <ActionForm action={decideApplication} label={C.decline} tone="quiet" hidden={{ id: a.id, decision: 'decline' }}>
                  <label className="w-full text-sm font-semibold sm:w-80">{C.reason}<input name="reason" maxLength={500} className={deskInput} /></label>
                </ActionForm>
              </li>))}</ul></Listed>
          ) : <Empty>{C.applicationsEmpty}</Empty>}
        </Card>
        <Card title={C.fleetsTab}>
          {crews.length ? (
            <Listed id="desk-crews" filters={['Status']} by={crews.map((f) => ({ Company: f.name, Added: dateTo(f.created_at), Status: f.status }))}><ul className="divide-y divide-slate-200" data-testid="desk-crews">{crews.map((f) => (
              <li key={f.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-bold text-slate-900">{f.name}</h3><Pill value={f.status} /></div>
                <p className="break-words text-sm text-slate-700">{f.owner_email}{f.phone ? ` · ${phoneDisplay(f.phone)}` : ''}</p>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Fact label={C.cols.fee}>{f.platform_fee_pct}</Fact>
                  <Fact label={C.cols.rating}>{f.rating ? `${f.rating} (${f.review_count ?? 0})` : C.notSet}</Fact>
                  <Fact label={C.areas}>{f.service_areas?.map(areaWord).join(', ') || C.notSet}</Fact>
                </dl>
                {f.paused_reason ? <p className="text-sm">{C.pausedFor}: {f.paused_reason}</p> : null}
                <div className="flex flex-wrap items-center gap-4"><Link href={`/staff/subcontractors/${f.id}`} className="inline-flex min-h-11 items-center text-sm text-teal-800 underline" aria-label={`${C.open}: ${f.name}`}>{C.open}</Link>{['declined', 'suspended'].includes(f.status) ? null : <ActionForm action={seeAccount} label={ADMIN_COPY.look.see} tone="quiet" hidden={{ kind: 'crew', id: f.id }} />}</div>
                <details>
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-800 underline">Change the fee or the status<span className="sr-only"> of {f.name}</span></summary>
                  <div className="mt-2 space-y-4">
                    <ActionForm action={saveDeskFee} label={C.save} tone="quiet" hidden={{ id: f.id }}>
                      <label className="text-sm font-semibold">{C.cols.fee}<input name="fee_pct" inputMode="numeric" maxLength={3} defaultValue={f.platform_fee_pct} className={`${deskInput} max-w-32`} /></label>
                    </ActionForm>
                    {['paused', 'suspended'].includes(f.status) ? <ActionForm action={setSubStatus} label={C.approve} hidden={{ id: f.id, status: 'active' }} /> : null}
                    {['active', 'paused', 'onboarding'].includes(f.status) ? (
                      <ActionForm action={setSubStatus} label={C.suspend} tone="quiet" hidden={{ id: f.id, status: 'suspended' }}>
                        <label className="w-full text-sm font-semibold sm:w-80">{C.suspendReason}<input name="reason" maxLength={300} className={deskInput} /></label>
                      </ActionForm>) : null}
                  </div>
                </details>
              </li>))}</ul></Listed>
          ) : <Empty>{C.empty}</Empty>}
        </Card>
        <Card title={C.terms}>
          <details><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-teal-800 underline">{C.termsNew}</summary>
            <div className="mt-2"><ActionForm action={announceTerms} label={C.termsSend}>
              <label className="w-full text-sm font-semibold">{C.termsWhat}<input name="title" required maxLength={120} className={deskInput} /></label>
              <label className="w-full text-sm font-semibold">{C.termsDetail}<textarea name="detail" required rows={4} maxLength={2000} className={`${deskInput} py-2`} /></label>
              <label className="text-sm font-semibold">{C.termsFrom}<input type="date" name="effective_on" required min={terms.first_day} className={deskInput} /></label>
            </ActionForm></div></details>
          {terms.rows.length ? <ul className="mt-3 divide-y divide-slate-200 text-sm" data-testid="desk-terms">{terms.rows.map((t) => (
            <li key={t.id} className="space-y-2 py-3">
              <p><span className="font-semibold">{t.title}</span> · {C.termsFrom.toLowerCase()} {longDay(t.effective_on)}{t.cancelled ? ` · ${C.termsOff}` : ''}</p>
              <details><summary className="inline-flex min-h-11 cursor-pointer items-center text-teal-800 underline">{C.termsRead}</summary><p className="whitespace-pre-wrap">{t.detail}</p></details>
              {t.open ? <ActionForm action={cancelTerms} label={C.termsCancel} tone="quiet" hidden={{ id: t.id }} /> : null}
            </li>))}</ul> : null}
        </Card>
        <Card title={D.title}>
          <p className="mb-3 text-sm text-slate-700">{D.sub}</p>
          <ActionForm action={makeDemoCode} label={D.make} tone="quiet" />
          {codes.length ? <ul className="mt-3 divide-y divide-slate-200 text-sm" data-testid="desk-demo-codes">{codes.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <p>{D.works} {dateTo(c.ends_at)} · {c.used_at ? `${D.used} ${dateTo(c.used_at)}` : D.unused}{c.by ? ` · ${c.by}` : ''}</p>
              <ActionForm action={stopDemoCode} label={D.stop} tone="quiet" hidden={{ id: c.id }} />
            </li>))}</ul> : null}
        </Card>
      </div>
    </>
  );
}
