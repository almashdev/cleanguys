import type { Now } from '../../api/staff-ops';
import { seesField } from '../../api/staff-ops';
import { Page, Section, Tiles, useMe, useOpen } from '../staff/parts';
import { useOps } from './parts';

// The site's /staff/live: what is happening this minute. It reads again every 5 seconds while it is on screen.
export function StaffLive() {
  const me = useMe(); const open = useOpen(); const r = useOps<Now>('live_now', {}, 5); const n = r.data;
  const link = (path: string, ok = true) => (ok ? open(path) ?? undefined : undefined);
  const field = seesField(me?.role ?? null);
  return (
    <Page title={r.copy.title ?? 'Live'} sub={r.copy.sub} loading={r.loading} error={r.error} reload={r.reload}>
      {n ? <>
        <Section title="On the site"><Tiles items={[{ label: 'Visitors now', value: n.visitors, go: link('/staff/visitors') }, { label: 'Ready to buy', value: n.hot_visitors, go: link('/staff/visitors') }]} /></Section>
        <Section title="Waiting for us" i={1}><Tiles items={[
          { label: 'New leads', value: n.leads_waiting, go: link('/staff/unanswered') }, { label: 'Texts to answer', value: n.texts_waiting, go: link('/staff/unanswered') },
          { label: 'Open To dos', value: n.open_todos, go: link('/staff/todos') }, { label: 'Unread alerts', value: n.unread_alerts, go: link('/staff/alerts') }]} /></Section>
        {field ? <Section title="In the field" i={2}><Tiles items={[
          { label: 'Jobs today', value: n.jobs_today, go: link('/staff/jobs') }, { label: 'Jobs in progress', value: n.jobs_in_progress, go: link('/staff/jobs') },
          { label: 'Crews clocked in', value: n.crews_clocked_in }, { label: 'Open problems', value: n.open_problems, go: link('/staff/incidents', me?.role !== 'sales') }]} /></Section> : null}
      </> : null}
    </Page>
  );
}
