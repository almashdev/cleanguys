import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { Button, Field, H1, Reveal, Sheet, Skeleton } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space, useTheme } from '@almash/kit/native-app/theme';
import { words } from '../../api';
import { useGo } from '../../nav';
import { place, type FleetJobRow } from '../../api/fleet';
import { Problem, useLoad } from '../partners/hooks';
import { JobRow } from './JobRow';
import { fleet, useFleetCopy } from './data';
import { guideScroll } from '../../guide-scroll';

const ACTIONS = [{ id: 'search', label: 'Search' }, { id: 'filter', label: 'Filter' }];
/** /fleet/jobs: every job of the company, newest first, with the site's status filter. Pull down: refresh, search, filter. */
export function FleetJobs() {
  const go = useGo(); const { c } = useTheme(); const { copy } = useFleetCopy();
  const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const [searching, setSearching] = useState(false); const [sheet, setSheet] = useState(false);
  const { data, err, code, loading, reload } = useLoad(() => fleet.jobs(status), [status]);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.jobs ?? []).filter((j: FleetJobRow) => !t || `${j.job_number} ${j.service} ${place(j)} ${j.status}`.toLowerCase().includes(t));
  }, [data, q]);
  const filters = copy?.filters ?? ['', 'assigned', 'scheduled', 'in_progress', 'completed', 'paid'];
  const chips = (after?: () => void) => filters.map((s) => <Button key={s || 'all'} kind={status === s ? 'primary' : 'quiet'} title={s ? words(s) : 'All'} onPress={() => { setStatus(s); after?.(); }} />);
  const header = (
    <View style={{ gap: space.m, padding: space.l, backgroundColor: c.bg }}>
      <H1>Jobs</H1>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{chips()}</View>
      {searching ? <Field label="Search jobs" value={q} onChangeText={setQ} autoFocus autoCapitalize="none" enterKeyHint="search" /> : null}
      <Problem err={err} code={code} retry={reload} />
      {data === null && loading ? <Skeleton lines={4} /> : null}
    </View>
  );
  return (
    <>
      <PullActionsList<FleetJobRow> renderScrollComponent={guideScroll}
        data={rows} keyExtractor={(j) => j.id} header={header} actions={ACTIONS} hasSearch onSearch={() => setSearching(true)} onRefresh={reload}
        onAction={(id) => { if (id === 'search') setSearching(true); else setSheet(true); }}
        renderItem={({ item, index }) => <View style={{ paddingHorizontal: space.l, paddingBottom: space.m }}><Reveal i={index}><JobRow j={item} open={() => go('FleetJob', { id: item.id })} /></Reveal></View>}
        ListEmptyComponent={data ? <Empty title={copy?.copy.noJobs ?? 'No jobs found'} /> : undefined}
      />
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filter by status">{chips(() => setSheet(false))}</Sheet>
    </>
  );
}
