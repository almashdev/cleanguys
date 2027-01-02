import { Linking } from 'react-native';
import { Button, Card, P } from '@almash/kit/native-app/ui';
import { dollars } from '../../api/staff';
import { CREW_LEAD_STATUS } from '../../api/crew-leads';
import { useGo } from '../../nav';
import type { ScreenProps } from '../../slice';
import { Empty } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import { beside } from '../../ui/split';
import { ActForm, Facts, Go, ListPage, Page, Pill, Section, useMe, useRead, when } from './parts';

// The site's /staff/crew-leads: crew companies that finders handed over. Take one, call, send the application.
interface Row { id: string; created_at: string; company: string; contact: string; email: string | null; phone: string | null; city: string | null; note: string | null; status: string; why: string | null; fee_cents: number;
  finder: string; owner_id: string | null; owner_name: string | null; mine: boolean; fleet_id: string | null }
interface One extends Row { history: Array<{ at: string; from: string | null; to: string; by: string | null }>; applications: Array<{ id: string; name: string; status: string }> }
interface Desk { open: boolean; rows: Row[]; one: One | null }
const say = (s: string) => CREW_LEAD_STATUS[s] ?? s;

function Company({ id }: { id: string }) {
  const go = useGo(); const role = useMe()?.role; const r = useRead<Desk>('crew_leads', { id }); const o = r.data?.one;
  if (!o) return <Page title="Crew company" loading={r.loading} error={r.error ?? (r.loading ? null : 'That company was not found.')} reload={r.reload} />;
  const before = ['new', 'talking', 'invited'].includes(o.status), early = ['new', 'talking'].includes(o.status), mine = !!o.owner_id && (o.mine || role === 'admin');
  const press = (what: string, label: string, quiet = true) => <ActForm key={what} name="crewLeadDo" label={label} kind={quiet ? 'quiet' : 'primary'} hidden={{ id: o.id, do: what }} onDone={r.reload} />;
  return (
    <Page title={o.company} sub={`Handed over by ${o.finder}, ${when(o.created_at)}`} reload={r.reload}>
      <Section title="Next step" right={<Pill value={say(o.status)} />} i={0}>
        <P quiet>{o.owner_name ? `With ${o.owner_name}` : 'Nobody has it yet'}</P>
        {before && !o.owner_id ? press('take', 'Take this company', false) : null}
        {mine ? <>
          {o.status === 'new' ? press('talked', 'We talked', false) : null}
          {early && o.email ? press('invite', 'Send the application', o.status === 'new') : null}
          {early && !o.email ? <P>There is no email address for the application. Help them apply on the site, then join the application here.</P> : null}
          {o.applications.length && o.status !== 'closed' ? <ActForm name="crewLeadDo" label="They applied with another address" kind="quiet" hidden={{ id: o.id, do: 'join' }} onDone={r.reload}
            fields={[{ k: 'fleet_id', label: 'Application', type: 'select', init: '', need: 'the application', options: [['', 'Choose the company'], ...o.applications.map((a) => [a.id, `${a.name} (${a.status})`] as const)] }]} /> : null}
          {before ? press('release', 'Give it back') : null}
          {before && !o.fleet_id ? <ActForm name="crewLeadDo" label="It did not work out" kind="quiet" hidden={{ id: o.id, do: 'close' }} onDone={r.reload} fields={[{ k: 'why', label: 'Why (only staff read it)', max: 300, need: 'the reason' }]} /> : null}
          {o.status === 'closed' && !o.fleet_id ? press('reopen', 'Open it again') : null}
        </> : null}
        {o.fleet_id ? <Go title="Open their application" onPress={() => go('StaffSub', { id: o.fleet_id! })} /> : null}
        {o.why ? <P>{`Closed because: ${o.why}`}</P> : null}
      </Section>
      <Section title="Contact" i={1}>
        <Facts rows={[['Person', o.contact], ['Phone', o.phone ? <Button key="p" kind="quiet" title={phoneText(o.phone)} onPress={() => Linking.openURL(`tel:${o.phone}`)} /> : 'Not given'],
          ['Email', o.email ? <Button key="e" kind="quiet" title={o.email} onPress={() => Linking.openURL(`mailto:${o.email}`)} /> : 'Not given'], ['City', o.city ?? 'Not given'], ['Fee when active', dollars(o.fee_cents)]]} />
        {o.note ? <Card><P>{o.note}</P></Card> : null}
      </Section>
      {o.history.length ? <Section title="History" i={2}>{o.history.map((h, i) => <P key={i}>{`${h.from ? `${say(h.from)} to ` : ''}${say(h.to)} · ${h.by ?? 'by itself'} · ${when(h.at)}`}</P>)}</Section> : null}
    </Page>
  );
}

function Companies({ params }: Partial<ScreenProps>) {
  const go = useGo(); const r = useRead<Desk>('crew_leads');
  if (params?.id) return <Company id={params.id} />;
  return (
    <ListPage<Row> title="Crew companies to call" sub="Companies our finders handed over. Take one, call them, and send the application." read={r} rows={r.data?.rows ?? []} keyOf={(x) => x.id}
      empty={r.data && !r.data.open ? 'Crew company finders are off. An Admin switches them on in Settings, Referral partners.' : 'No company yet. A finder hands them over on their own page.'}
      render={(x) => <Go title={x.company} trailing={when(x.created_at)} detail={`${x.city ?? 'No city'} · ${x.owner_name ?? 'Nobody yet'}`} status={say(x.status)} onPress={() => go('StaffCrewLeads', { id: x.id })} />} />
  );
}
export const StaffCrewLeads = beside<Partial<ScreenProps>>({ opens: ['StaffCrewLeads'], title: 'Companies', icon: 'crew', empty: 'Choose a company to see it here.' }, Companies);
