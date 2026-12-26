import Link from 'next/link';
import { ADMIN_COPY } from '@/features/admin/copy';
import { deskInput, Fact } from '@/features/admin/desk-ui';
import { adminFleets } from '@/features/admin/legacy';
import { areaWord, plainWord } from '@/features/admin/words';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, Pill } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { saveDeskFee } from '@/server/actions/admin-desk';
import { decideApplication, setSubStatus } from '@/server/actions/subs-staff';
import { requireAdmin } from '@/server/session';
import { dateTo } from '@/lib/clock';
import { phoneDisplay } from '@/server/facts';

const C = ADMIN_COPY.fleets;

export default async function AdminFleetsPage() {
  const { fleets, applications } = await adminFleets(await requireAdmin('/admin/fleets'));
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
                <p><Link href={`/staff/subcontractors/${f.id}`} className="inline-flex min-h-11 items-center text-sm text-teal-800 underline" aria-label={`${C.open}: ${f.name}`}>{C.open}</Link></p>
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
      </div>
    </>
  );
}
