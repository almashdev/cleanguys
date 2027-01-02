import { Linking, View } from 'react-native';
import { Button, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { useGo } from '../../nav';
import type { ScreenProps } from '../../slice';
import { Empty } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import { ShareLink } from '../../ui/share';
import { beside } from '../../ui/split';
import { ActForm, Facts, Go, ListPage, Page, Pill, Section, Tiles, useMe, useRead, when } from './parts';

// The site's /staff/referrals: people who send clients. Sales add them, Finance prepare what they are owed.
interface Row { id: string; name: string; kind: string; code: string; link: string; active: boolean; leads: number; jobs: number; earned_cents: number; sent_cents: number; preparing_cents: number; owed_cents: number; companies?: number; companies_active?: number }
interface One extends Row { email: string; phone: string | null; lines: Array<{ id: string; at: string; job_id: string | null; crew_lead_id?: string | null; job_number: string; base_cents: number; rate_bp: number; cents: number }>;
  payouts: Array<{ id: string; reference: string; cents: number; status: string; eligible_at: string; sent_at: string | null; why: string | null }> }
interface Desk { rate_bp: number; min_cents: number; limit_cents?: number; finders_on?: boolean; finder_fee_cents?: number; rows: Row[]; one: One | null }
const KINDS = [['realtor', 'Realtor'], ['property_manager', 'Property manager'], ['cleaner', 'Cleaner'], ['other', 'Other']] as const;
const FINDER = ['crew_finder', 'Crew company finder'] as const;
const kind = (k: string) => k === FINDER[0] ? FINDER[1] : KINDS.find(([v]) => v === k)?.[1] ?? 'Other';
const signed = (c: number) => (c < 0 ? `minus ${dollars(-c)}` : dollars(c));

function Partner({ id }: { id: string }) {
  const go = useGo(); const role = useMe()?.role;
  const r = useRead<Desk>('referrals', { id }); const o = r.data?.one;
  if (!o) return <Page title="Referral partner" loading={r.loading} error={r.error ?? (r.loading ? null : 'That partner was not found.')} reload={r.reload} />;
  const min = r.data!.min_cents; const sales = role === 'sales' || role === 'admin', finance = role === 'finance' || role === 'admin', finds = o.kind === FINDER[0];
  return (
    <Page title={o.name} sub={`${kind(o.kind)} · code ${o.code}`} reload={r.reload}>
      <View style={{ flexDirection: 'row' }}><Pill value={o.active ? 'active' : 'paused'} /></View>
      <Tiles items={[finds ? { label: 'Active', value: o.companies_active ?? 0 } : { label: 'Leads', value: o.leads }, { label: 'Earned', value: signed(o.earned_cents) }, { label: 'Paid out', value: dollars(o.sent_cents) }, { label: 'Owed', value: signed(o.owed_cents) }]} />
      {finance ? <Section title="Payout" i={0}>
        {o.owed_cents >= Math.max(min, 1) ? role !== 'admin' && o.owed_cents > (r.data?.limit_cents ?? Infinity) ? <P>An Admin prepares this one.</P> : <ActForm name="prepareReferralPayout" label="Prepare the payout" hidden={{ id: o.id, cents: String(o.owed_cents), kind: o.kind }} onDone={r.reload} />
          : <P>{o.owed_cents < 0 ? 'A refund came after a payout. The next commissions make it up.' : `Payouts start at ${dollars(min)}.`}</P>}
      </Section> : null}
      {finds ? <Section title="Companies" i={1}><P>{`${o.companies === 1 ? '1 company' : `${o.companies ?? 0} companies`} handed over.`}</P>{sales ? <Go title="Crew companies to call" onPress={() => go('StaffCrewLeads')} /> : null}</Section>
        : <Section title="Link for clients" i={1}><ShareLink url={o.link} /></Section>}
      <Section title="Contact" i={2}>
        <Facts rows={[['Email', <Button key="e" kind="quiet" title={o.email} onPress={() => Linking.openURL(`mailto:${o.email}`)} />], ['Phone', o.phone ? <Button key="p" kind="quiet" title={phoneText(o.phone)} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : 'Not given']]} />
        {sales ? <>
          <ActForm name="changeReferralPartner" label="Send a new private link" kind="quiet" hidden={{ id: o.id, do: 'new_link' }} onDone={r.reload} />
          <ActForm key={String(o.active)} name="changeReferralPartner" label={o.active ? 'Pause' : 'Resume'} kind="quiet" hidden={{ id: o.id, do: o.active ? 'pause' : 'resume' }} onDone={r.reload} />
        </> : null}
      </Section>
      <Section title="Statement" i={3}>{o.lines.length ? o.lines.map((e) => {
        const to = e.job_id ? () => go('StaffJob', { id: e.job_id! }) : sales && e.crew_lead_id ? () => go('StaffCrewLeads', { id: e.crew_lead_id! }) : null;
        const detail = `${when(e.at)} · ${!e.job_id ? 'the company is active' : e.cents < 0 ? 'taken back after a refund' : `${e.rate_bp / 100}% of ${dollars(e.base_cents)}`}`;
        return to ? <Go key={e.id} title={e.job_number} trailing={signed(e.cents)} detail={detail} onPress={to} /> : <P key={e.id}>{`${e.job_number}: ${signed(e.cents)}. ${detail}`}</P>; }) : <Empty title="Nothing earned yet." />}</Section>
      {o.payouts.length ? <Section title="Payouts" i={4}>{o.payouts.map((y) => <View key={y.id} style={{ gap: space.xs }}><P>{`${y.reference} · ${dollars(y.cents)}`}</P><View style={{ flexDirection: 'row' }}><Pill value={y.status} /></View><P quiet>{y.why ?? (y.sent_at ? `Sent ${when(y.sent_at)}` : `Goes from ${when(y.eligible_at)}`)}</P>
        {finds && y.status === 'held' && role === 'admin' ? <><ActForm name="approveFinderPayout" label="Approve it" hidden={{ id: y.id, partner: o.id }} onDone={r.reload} /><ActForm name="cancelFinderPayout" label="Cancel it" kind="quiet" hidden={{ id: y.id }} onDone={r.reload} fields={[{ k: 'reason', label: 'Why', max: 300, need: 'the reason' }]} /></> : null}</View>)}</Section> : null}
    </Page>
  );
}

function Partners({ params }: Partial<ScreenProps>) {
  const go = useGo(); const role = useMe()?.role; const r = useRead<Desk>('referrals'); const d = r.data;
  if (params?.id) return <Partner id={params.id} />;
  return (
    <ListPage<Row> title="Referral partners" sub={d ? `Realtors, property managers and cleaners who send clients. They earn ${d.rate_bp / 100}% of a new client's job before tax, once it is done and paid.${d.finders_on ? ` A crew company finder earns ${dollars(d.finder_fee_cents)} for each company that becomes active.` : ''}` : undefined}
      read={r} rows={d?.rows ?? []} keyOf={(x) => x.id} empty="No partner yet."
      top={role === 'sales' || role === 'admin' ? <Section title="Add a partner">
        <P quiet>Add someone who agreed to take part. They get their link, code and private page by email.</P>
        <ActForm name="addReferralPartner" label="Add and send the link" kind="quiet" onDone={r.reload} fields={[
          { k: 'name', label: 'Name', max: 120, need: 'the name' }, { k: 'kind', label: 'Kind', type: 'select', options: d?.finders_on ? [...KINDS, FINDER] : KINDS },
          { k: 'email', label: 'Email', type: 'email', max: 200, need: 'the email' }, { k: 'phone', label: 'Phone (optional)', type: 'phone', max: 40 }]} />
      </Section> : null}
      render={(x) => <Go title={x.name} trailing={`Owed ${signed(x.owed_cents)}`} detail={`${kind(x.kind)} · ${x.code} · ${x.kind === FINDER[0] ? `${x.companies === 1 ? '1 company' : `${x.companies ?? 0} companies`} · ${x.companies_active ?? 0} active` : `${x.leads === 1 ? '1 lead' : `${x.leads} leads`} · ${x.jobs === 1 ? '1 paid job' : `${x.jobs} paid jobs`}`}`} status={x.active ? undefined : 'paused'} onPress={() => go('StaffReferrals', { id: x.id })} />} />
  );
}
export const StaffReferrals = beside<Partial<ScreenProps>>({ opens: ['StaffReferrals'], title: 'Partners', icon: 'user', empty: 'Choose a partner to see what they earned.' }, Partners);
