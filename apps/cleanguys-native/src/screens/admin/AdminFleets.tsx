import { useState } from 'react';
import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { Chips, Page, Pill, Section } from '../staff/parts';
import { SeeAccount } from './SeeAccount';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/fleets (the crews): each crew with its plan, fee and rating; turn on, suspend with a reason or
// change the fee. A pending application is approved to onboard or declined with a reason the applicant reads (as on the site).
interface Fleet { id: string; name: string; owner_email: string; plan: string; status: string; platform_fee_pct: number; rating: number | null; review_count: number; stripe_account_id: string | null }
interface Application { id: string; business_name: string; contact_email: string; contact_phone: string | null; services_offered: string[] | null; service_areas: string[] | null; years_experience: number | null }

export function AdminFleets() {
  const r = useAdminRead<{ fleets: Fleet[]; applications: Application[]; copy: Copy }>('fleets'); const d = r.data; const C = d?.copy ?? ({} as Copy); const cols = C.cols ?? {};
  const [tab, setTab] = useState('fleets');
  const apps = d?.applications ?? [];
  return (
    <Page title={C.title ?? 'Crews'} {...r}>
      {d ? <>
        <Chips label="Show" value={tab} onChange={setTab} options={[['fleets', C.fleetsTab], ['applications', `${C.applicationsTab}${apps.length ? ` (${apps.length})` : ''}`]]} />
        {tab === 'fleets' ? <Section title={C.title} i={0}>
          {d.fleets.length === 0 ? <Empty title={C.empty} /> : d.fleets.map((f) => (
            <View key={f.id} style={{ gap: space.s, paddingBottom: space.l }}>
              <P>{f.name}</P>
              <P quiet>{[f.owner_email, `${cols.plan}: ${f.plan}`, `${cols.rating}: ${f.rating ? `${f.rating} (${f.review_count})` : C.notSet}`, `${cols.payout}: ${f.stripe_account_id ? C.connected : C.notSet}`].join(' · ')}</P>
              <Pill value={f.status} />
              {['declined', 'suspended'].includes(f.status) ? null : <SeeAccount kind="crew" id={f.id} name={f.name} />}
              <AdminForm name="fleetSave" label={C.save} kind="quiet" keep hidden={{ id: f.id }} onDone={r.reload} fields={[{ k: 'platform_fee_pct', label: cols.fee, type: 'int', init: String(f.platform_fee_pct), need: 'the fee' }]} />
              {['paused', 'suspended'].includes(f.status) ? <AdminForm name="fleetSave" label={C.approve} hidden={{ id: f.id, status: 'active' }} onDone={r.reload} /> : null}
              {['active', 'paused', 'onboarding'].includes(f.status) ? <AdminForm name="fleetSave" label={C.suspend} kind="quiet" hidden={{ id: f.id, status: 'suspended' }} onDone={r.reload} fields={[{ k: 'reason', label: C.suspendReason, max: 300, need: 'the reason' }]} /> : null}
            </View>))}
        </Section> : <Section title={C.applicationsTab} i={0}>
          {apps.length === 0 ? <Empty title={C.applicationsEmpty} /> : apps.map((a) => (
            <View key={a.id} style={{ gap: space.s, paddingBottom: space.l }}>
              <P>{a.business_name}</P>
              <P quiet>{`${a.contact_email} · ${a.contact_phone ?? ''}`}</P>
              {a.services_offered?.length ? <P quiet>{`${C.services}: ${a.services_offered.join(', ')}`}</P> : null}
              {a.service_areas?.length ? <P quiet>{`${C.areas}: ${a.service_areas.join(', ')}`}</P> : null}
              <P quiet>{`${a.years_experience ?? 0} ${C.experience}`}</P>
              <AdminForm name="applicationDecide" label={C.approveApplication} hidden={{ id: a.id, decision: 'approve' }} onDone={r.reload} />
              <AdminForm name="applicationDecide" label={C.decline} kind="quiet" hidden={{ id: a.id, decision: 'decline' }} onDone={r.reload}
                fields={[{ k: 'reason', label: C.reason, type: 'area', max: 500, need: 'the reason' }]} />
            </View>))}
        </Section>}
      </> : null}
    </Page>
  );
}
