import 'server-only';
import { visitSeen, type VisitEvent } from '@almash/kit/live-map/beacon';
import { createLiveMapRoute, type LiveMapRpc, type Viewer } from '@almash/kit/live-map/server';
import { door, server } from '@/lib/db';
import { env } from '@/lib/env';
import { LENS_SKIP } from '@/lib/lens-skip';
import { rateKey } from './request';
import { staff } from './session';

// The Live map (REQ-112, kit live-map): the visits come from this site's own beacon (/api/t), the map is read by Admin and Sales
// through the door (staff_read:live_map) and by the hub on its signed route.
const STAFF_COOKIE = /^(__Host-cleanguys_sso|cleanguys_staff)=/;
const OWN_PAGES = new RegExp(`${LENS_SKIP.source}|^\\/(fleet|sign|pay|unsubscribe|investor)(\\/|$)`, 'i');

/** One sign of life of a public page. A staff browser, a bot and a private page are left out; it never fails the visitor. */
export async function seeVisit(headers: Headers, event: VisitEvent, v: { sid: string; path?: string | null; ref?: string | null; utm?: { source?: string; medium?: string } }): Promise<boolean> {
  return visitSeen(async <T,>(_: string, a: Record<string, unknown>) => server<T>('visit_seen', a.p as Record<string, unknown>), {
    headers, event, path: v.path, session: v.sid, visitor: await rateKey(headers), referrer: v.ref ? `https://${v.ref}` : null, utm: v.utm,
    staff: (headers.get('cookie') ?? '').split(/;\s*/).some((c) => STAFF_COOKIE.test(c))
  }, { skip: OWN_PAGES, host: new URL(env.siteOrigin).hostname, allowHeadless: env.allowHeadless });
}

const rpc: LiveMapRpc = async <T,>(fn: string, a: Record<string, unknown>) => {
  if (fn !== 'live_map') return server<T>('live_map_data');
  const { by, aal, part } = a.p as { by: string; aal: string; part?: string };
  return door<T>({ id: by, aal }, 'staff_read', 'live_map', part ? { part } : {});
};
// the app's staff member is named by the app's own sign-in (features/mobile/slices/staff-ops.ts); the website's by its session
const inApp = new WeakMap<Request, Viewer>();
export const liveMap = createLiveMapRoute({ rpc, roles: ['sales'], staff: async (req) => {
  const had = inApp.get(req);
  if (had) return had;
  const s = await staff();
  return s && !s.suspended ? { id: s.id, aal: s.aal, role: s.role } : null;
} });
/** The same answer for the app (`?now=1`, `?since=`): one read serves the website and the phones. */
export function liveMapFor(req: Request, who: Viewer): Promise<Response> { inApp.set(req, who); return liveMap.GET(req); }
