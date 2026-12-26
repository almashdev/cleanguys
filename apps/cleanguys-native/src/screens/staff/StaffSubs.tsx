import { useState } from 'react';
import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { words } from '../../api';
import { longDay, n } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { Go, ListPage, Pill, useRead } from './parts';
import { STEP_LABEL } from './labels';

// The site's /staff/subcontractors: applications to answer, companies setting up, the active ones with their rating,
// open flags and next document expiry. Dispatch decide; Sales and Finance read.
interface Row { id: string; name: string; status: string; paused_reason: string | null; contact_name: string | null; services: string[]; areas: string[]; rating: number | null; review_count: number | null;
  open_flags: number; docs_waiting: number; next_expiry: string | null; steps: Record<string, boolean>; applied_at: string; site: string | null; first_choice?: boolean }
const FILTERS = [['all', 'All'], ['applied', 'Applications'], ['onboarding', 'Setting up'], ['active', 'Active'], ['paused', 'Paused']] as const;

function List({ params }: Partial<ScreenProps>) {
  const go = useGo();
  const [filter, setFilter] = useState(FILTERS.some(([k]) => k === params?.filter) ? params!.filter! : 'all');
  const r = useRead<Row[]>('subs', { filter });
  const rows = r.data ?? [];
  return (
    <ListPage<Row> title="Subcontractors" sub="The companies that do our jobs. New applications come from the public page Become a subcontractor; a company is active once every onboarding step is done."
      read={r} rows={rows} filters={{ options: FILTERS, value: filter, onChange: setFilter }} top={<P quiet>{n(rows.length, 'company', 'companies')}</P>} empty="No company here yet." keyOf={(x) => x.id}
      render={(x) => {
        const left = Object.entries(x.steps).filter(([, ok]) => !ok).map(([k]) => STEP_LABEL[k] ?? k);
        return (
          <View style={{ gap: space.xs }}>
            <Go title={`${x.name}${x.contact_name ? ` · ${x.contact_name}` : ''}`} onPress={() => go('StaffSub', { id: x.id })}
              detail={[x.first_choice ? 'First choice' : null, words(x.services.join(', ').replace(/-/g, ' ')), x.areas.length ? n(x.areas.length, 'area') : null, x.rating ? `${Number(x.rating).toFixed(1)} of 5 (${x.review_count})` : null, x.open_flags ? n(x.open_flags, 'open flag') : null,
                x.docs_waiting ? `${n(x.docs_waiting, 'document')} to check` : null, x.next_expiry ? `documents good until ${longDay(x.next_expiry)}` : null, x.site ? `partner site ${x.site}` : null].filter(Boolean).join(' · ')} />
            {x.status === 'onboarding' && left.length ? <P quiet>Left: {left.join(', ')}</P> : null}
            <Pill value={x.status === 'pending' ? 'applied' : x.status} />
          </View>
        );
      }} />
  );
}
export const StaffSubs = beside({ opens: ['StaffSub'], title: 'Subcontractors', icon: 'crew', empty: 'Choose a company to see it here.' }, List);
