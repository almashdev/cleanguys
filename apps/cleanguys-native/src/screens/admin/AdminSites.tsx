import { Linking, View } from 'react-native';
import { Note, P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { Page, Pill, Section, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/sites: the subcontractors' own booking sites. The minimum price per service, each site's own fee,
// pausing a site. A site's address opens the company's own site (not a CleanGuys page).
interface Data { fee_pct: number; root: string; sub: string; services: Array<{ slug: string; name: string; floor_cents: number | null }>;
  rows: Array<{ fleet_id: string; company: string; brand_name: string; status: string; origin: string; plan_line: string; plan: { source: string } | null; fee_bps: number; own_fee: boolean; paused_reason: string | null; live_at: string | null; leads: number; jobs: number; fees_cents: number }>; copy: Copy }

export function AdminSites() {
  const r = useAdminRead<Data>('sites'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Partner sites'} sub={d?.sub} {...r}>
      {d ? <>
        {!d.root ? <Note kind="warn">{C.notReady}</Note> : null}
        <Section title={C.floors} i={0}>
          <P quiet>{C.floorsSub}</P>
          {d.services.map((s) => (
            <View key={s.slug} style={{ gap: space.xs, paddingBottom: space.m }}>
              <AdminForm name="saveFloor" label={C.save} kind="quiet" keep hidden={{ slug: s.slug }} onDone={r.reload}
                fields={[{ k: 'floor', label: `${s.name} ${C.floorLabel}`, type: 'money', init: s.floor_cents ? (s.floor_cents / 100).toFixed(2) : '' }]} />
              {!s.floor_cents ? <P quiet>{C.closed}</P> : null}
            </View>))}
        </Section>
        <Section title={`${d.rows.length} site${d.rows.length === 1 ? '' : 's'}`} i={1}>
          {d.rows.length === 0 ? <Empty title={C.empty} /> : d.rows.map((x) => (
            <View key={x.fleet_id} style={{ gap: space.s, paddingBottom: space.l }}>
              <Row title={`${x.brand_name} (${x.company})`} detail={`${x.origin}${x.live_at ? ` · live since ${when(x.live_at)}` : ''}`} onPress={() => { Linking.openURL(x.origin).catch(() => {}); }} />
              <Pill value={x.status} />
              <P quiet>{`${x.leads} requests · ${x.jobs} jobs · fees kept ${dollars(x.fees_cents)} · fee ${(x.fee_bps / 100).toFixed(2)} percent${x.own_fee ? ' (its own)' : ''}${x.paused_reason ? ` · paused: ${x.paused_reason}` : ''}`}</P>
              <P quiet>{x.plan_line}</P>
              <AdminForm name="saveSite" label={C.saveFee} kind="quiet" keep hidden={{ fleet_id: x.fleet_id }} onDone={r.reload}
                fields={[{ k: 'fee_pct', label: C.ownFee, type: 'money', init: x.own_fee ? (x.fee_bps / 100).toString() : '' }]} />
              {x.status === 'paused'
                ? <AdminForm name="saveSite" label={C.unpause} kind="quiet" hidden={{ fleet_id: x.fleet_id, status: 'draft' }} onDone={r.reload} />
                : <AdminForm name="saveSite" label={C.pause} kind="quiet" hidden={{ fleet_id: x.fleet_id, status: 'paused' }} onDone={r.reload} fields={[{ k: 'reason', label: C.reason, max: 300 }]} />}
              {x.plan?.source === 'granted' ? <AdminForm name="sitePlan" label={C.proEnd} kind="quiet" hidden={{ fleet_id: x.fleet_id, do: 'end' }} onDone={r.reload} />
                : x.plan ? null : <AdminForm name="sitePlan" label={C.pro} kind="quiet" hidden={{ fleet_id: x.fleet_id, do: 'grant' }} onDone={r.reload} fields={[{ k: 'until', label: C.proUntil, type: 'date' }, { k: 'note', label: C.proNote, max: 300 }]} />}
            </View>))}
        </Section>
      </> : null}
    </Page>
  );
}
