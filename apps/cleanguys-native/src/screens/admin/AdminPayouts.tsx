import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { Page, Section, when } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/payouts: switch Airwallex sending on or off, verify a company's bank account (after a call), approve
// a payout that waits for an Admin. Nothing is sent without an approval; without a verified bank it is paid by hand.
interface Data {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; company: string | null }>;
  waiting: Array<{ id: string; company: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean }>;
  failed: Array<{ id: string; reference: string; amount_cents: number; error: string | null }>;
  on: boolean; copy: Copy;
}

export function AdminPayouts() {
  const r = useAdminRead<Data>('payouts'); const d = r.data; const C = d?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Payouts to banks'} sub={C.sub} {...r}>
      {d ? <>
        <Section title={C.sending} i={0}>
          <P>{d.on ? C.on : C.off}</P>
          <AdminForm name="switchPayouts" label={d.on ? C.turnOff : C.turnOn} kind="quiet" hidden={{ on: d.on ? 'false' : 'true' }} onDone={r.reload} />
        </Section>
        <Section title={`${C.banks} (${d.banks.length})`} i={1}>
          {d.banks.length === 0 ? <Empty title={C.none} /> : d.banks.map((b) => (
            <View key={b.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{`${b.company ?? C.company}: ${b.holder}, institution ${b.institution_no}, transit ${b.transit_no}, account ending ${b.last4}`}</P>
              <AdminForm name="verifyPayoutBank" label={C.verify} hidden={{ id: b.id }} onDone={r.reload} />
            </View>))}
        </Section>
        <Section title={`${C.approveTitle} (${d.waiting.length})`} i={2}>
          {d.waiting.length === 0 ? <Empty title={C.none} /> : d.waiting.map((w) => (
            <View key={w.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{`${w.company ?? C.payee}: ${dollars(w.amount_cents)} for ${w.reference} · goes ${when(w.eligible_at)}`}</P>
              {w.bank_verified ? <AdminForm name="approvePayout" label={C.approve} hidden={{ id: w.id }} onDone={r.reload} /> : <P quiet>{C.byHand}</P>}
            </View>))}
        </Section>
        {d.failed.length ? <Section title={C.failed} i={3}>{d.failed.map((f) => <P key={f.id}>{`${dollars(f.amount_cents)} for ${f.reference}: ${f.error ?? 'failed'}`}</P>)}</Section> : null}
      </> : null}
    </Page>
  );
}
