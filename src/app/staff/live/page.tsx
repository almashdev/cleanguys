import { Card, PageTitle, Tile, TILE_GRID } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

// From CarmaCars Live: what is happening this minute. The page refreshes by itself (the staff layout polls the topics).
interface Now { visitors: number; hot_visitors: number; leads_waiting: number; texts_waiting: number; open_todos: number; jobs_today: number; jobs_in_progress: number; crews_clocked_in: number; open_problems: number; unread_alerts: number }
export default async function LiveNow() {
  const me = await requireStaff('/staff/live');
  const n = await door<Now>(me, 'staff_read', 'live_now');
  const seller = me.role === 'admin' || me.role === 'sales';
  const show = seller || me.role === 'dispatch';
  return (
    <>
      <PageTitle title={COPY.live.title} sub={COPY.live.sub} />
      <div className="space-y-6">
        <Card title="On the site"><div className={TILE_GRID}><Tile label="Visitors now" value={n.visitors} href={seller ? '/staff/visitors' : undefined} /><Tile label="Ready to buy" value={n.hot_visitors} href={seller ? '/staff/visitors' : undefined} /></div></Card>
        <Card title="Waiting for us"><div className={TILE_GRID}>
          <Tile label="New leads" value={n.leads_waiting} href="/staff/unanswered" /><Tile label="Texts to answer" value={n.texts_waiting} href="/staff/unanswered" />
          <Tile label="Open To dos" value={n.open_todos} href="/staff/todos" /><Tile label="Unread alerts" value={n.unread_alerts} href="/staff/alerts" /></div></Card>
        {show ? <Card title="In the field"><div className={TILE_GRID}>
          <Tile label="Jobs today" value={n.jobs_today} href="/staff/jobs" /><Tile label="Jobs in progress" value={n.jobs_in_progress} href="/staff/jobs" />
          <Tile label="Crews clocked in" value={n.crews_clocked_in} /><Tile label="Open problems" value={n.open_problems} href={me.role === 'sales' ? undefined : '/staff/incidents'} /></div></Card> : null}
      </div>
    </>
  );
}
