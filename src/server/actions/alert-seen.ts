'use server';
import { server } from '@/lib/db';
import { staff } from '@/server/session';

/** The signed-in person looked at these alerts, or at this page: their own alerts about it are read on every device (0146). Returns
 *  how many became read; a failure reads none and never stops a page. */
export async function seeAlerts(ids: string[], path: string): Promise<number> {
  const s = await staff();
  if (!s || s.suspended) return 0;
  return server<number>('alert_seen', { staff: s.id, ids: ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200), path: String(path).slice(0, 400) }).catch(() => 0);
}
