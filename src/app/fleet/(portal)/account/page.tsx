import Image from 'next/image';
import { deskInput } from '@/features/admin/desk-ui';
import { FLEET_COPY } from '@/features/site-pages/fleet';
import { CREW_NOTICE_COPY, type NoticeChoice } from '@/features/notices/choices';
import { NoticeCard } from '@/features/notices/NoticeCard';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, PageTitle } from '@/features/staff/ui';
import { server } from '@/lib/db';
import { crewAccount, crewNotices } from '@/server/actions/crew';
import { catalogue, phoneDisplay } from '@/server/facts';
import { crewCall, crewOf, signedUrl } from '@/server/legacy-portal';

interface Account { name: string; phone: string | null; email: string; plan: string; logo_key: string | null; logo_url: string | null; services: string[]; service_areas: string[] }
/** Boxes to tick. The key holds what is saved, so the boxes follow the saved list after a save. */
const boxes = (name: string, legend: string, list: Array<{ slug: string; name: string }>, on: string[]) => (
  <fieldset className="w-full" key={`${name}-${on.join()}`}><legend className="text-sm font-semibold">{legend}</legend>
    <div className="mt-1 grid gap-x-4 sm:grid-cols-2">{list.map((s) => <label key={s.slug} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name={name} value={s.slug} defaultChecked={on.includes(s.slug)} className="h-5 w-5 accent-teal-700" />{s.name}</label>)}</div></fieldset>
);

export default async function FleetAccountPage() {
  const [a, c] = await Promise.all([crewCall<Account>('account'), catalogue()]);
  const notices = await server<NoticeChoice[]>('crew_notices', { crew_email: (await crewOf())!.email });
  const logo = (await signedUrl(a.logo_key)) ?? a.logo_url;
  return (
    <div className="max-w-2xl">
      <PageTitle title="Your company" sub={`Signed in as ${a.email}`} />
      <div className="space-y-6">
        <Card title="Company details">
          <ActionForm action={crewAccount} label="Save">
            {logo ? <div className="relative h-20 w-20 overflow-hidden rounded-lg border border-slate-200 bg-white"><Image src={logo} alt={`${a.name} logo`} fill unoptimized className="object-contain" /></div> : null}
            <label className="w-full text-sm font-semibold">Logo (PNG or JPEG, optional)<input type="file" name="logo" accept="image/jpeg,image/png" className="mt-1 block min-h-11 w-full text-sm font-normal" /></label>
            <label className="w-full text-sm font-semibold">Company name<input name="name" required maxLength={120} defaultValue={a.name} autoComplete="organization" className={deskInput} /></label>
            <label className="w-full text-sm font-semibold">Phone<input name="phone" type="tel" maxLength={40} defaultValue={phoneDisplay(a.phone ?? '')} autoComplete="tel" className={deskInput} /></label>
            {boxes('services', 'Services you do', c.services, a.services)}
            {boxes('service_areas', 'Where you work', c.areas, a.service_areas)}
          </ActionForm>
        </Card>
        <NoticeCard choices={notices} copy={CREW_NOTICE_COPY} action={crewNotices} />
        <Card title={FLEET_COPY.payoutsTitle}><p className="text-sm">{FLEET_COPY.payoutsNote}</p><p className="mt-2 text-sm">{FLEET_COPY.planNote}</p></Card>
      </div>
    </div>
  );
}
