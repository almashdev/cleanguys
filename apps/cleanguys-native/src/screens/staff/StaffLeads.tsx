import { useState } from 'react';
import { P } from '@almash/kit/native-app/ui';
import { View } from 'react-native';
import { space } from '@almash/kit/native-app/theme';
import { n } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { ActForm, Chips, Go, ListPage, Pill, useMe, useRead, when } from './parts';

// The site's /staff/leads: every form on the site, the ones to call now first. Take a lead to make it yours.
interface Lead { id: string; created_at: string; status: string; form: string; name: string | null; city: string | null; service: string | null; owner_name: string | null; in_service_area: boolean | null; request_number: string | null; heat?: string | null; opens_at?: string | null; claim_until?: string | null }
const WHO = [['all', 'Everyone'], ['unassigned', 'No owner'], ['mine', 'Mine']] as const;
const STATUS = [['open', 'Open'], ['new', 'New'], ['contacted', 'Contacted'], ['quoted', 'Quoted'], ['won', 'Won'], ['lost', 'Lost'], ['all', 'All']] as const;

function List({ params }: Partial<ScreenProps>) {
  const go = useGo();
  const [who, setWho] = useState(WHO.some(([k]) => k === params?.who) ? params!.who! : 'all');
  const [status, setStatus] = useState(STATUS.some(([k]) => k === params?.status) ? params!.status! : 'open');
  const r = useRead<Lead[]>('leads', { who, status });
  const rows = r.data ?? []; const me = useMe();
  return (
    <ListPage<Lead> title="Leads" sub="The ones to call now are first. Take a lead to make it yours." read={r} rows={rows}
      filters={{ options: STATUS, value: status, onChange: setStatus }}
      top={<><Chips label="Whose leads" options={WHO} value={who} onChange={setWho} /><P>{n(rows.length, 'lead')}</P>{me?.role === 'sales' || me?.role === 'admin' ? <Go title="Set aside" detail="Emails that made no lead" onPress={() => go('StaffAside')} /> : null}</>}
      empty="No leads match. When someone sends a form it shows here within seconds." keyOf={(l) => l.id}
      render={(l) => (
        <View style={{ gap: space.s }}>
          <Go title={l.name ?? 'No name given'} trailing={when(l.created_at)} onPress={() => go('StaffLead', { id: l.id })}
            detail={[l.heat, l.request_number, l.service ?? (l.form === 'quote' ? 'Quote' : l.form === 'unfinished' ? 'Unfinished form' : 'Message'), l.city ?? 'Not given', l.in_service_area === false ? 'Outside the service area' : null, l.owner_name ? `Owner: ${l.owner_name}${l.claim_until ? ` until ${when(l.claim_until)}` : ''}` : l.opens_at ? `Open to you ${when(l.opens_at)}` : null].filter(Boolean).join(' · ')} />
          <Pill value={l.status} />
          {l.owner_name || l.opens_at ? null : <ActForm name="claimLead" label="Take it" kind="quiet" hidden={{ id: l.id }} onDone={r.reload} />}
        </View>
      )} />
  );
}
export const StaffLeads = beside({ opens: ['StaffLead'], title: 'Leads', icon: 'user', empty: 'Choose a lead to see it here.' }, List);
