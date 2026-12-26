import 'server-only';
import { bugShotKey, type BugReportRead } from '@almash/kit/bug-report';
import { createBugReportRoute } from '@almash/kit/bug-report/route';
import { documents } from '@/integrations/esign';
import { Refusal, server } from '@/lib/db';
import { env } from '@/lib/env';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { rateHit, rateKeyOf } from './request';
import { rpc } from './uploads';

type Shot = { path: string; mime: string; bytes: number; kind: string };
/** Keeps a checked bug report's pictures in the private store (keys made here) and records the report. For app
 *  builds before the picture queue; the website and newer apps use bugReportRoute. */
export async function storeBugReport(by: string, r: Extract<BugReportRead, { ok: true }>) {
  const shots: Shot[] = [];
  for (const s of r.shots) {
    const path = bugShotKey(r.report.id, s.ext);
    await documents().put(path, s.bytes, s.mime);
    shots.push({ path, mime: s.mime, bytes: s.bytes.length, kind: s.kind });
  }
  return server<{ id: string; number: string }>('kit_bug_report_create', { p_by: by, p: { ...r.report, portal: 'staff', screenshots: shots } });
}

/** The whole route behind Report a bug (kit bug-report, REQ-112), for the website and the app: one picture ahead of its report, and
 *  the report whose pictures are there already. A picture and a report are kept once for their key however often they are sent;
 *  60 pictures an hour a person. `who` is the signed-in staff member, asked by the caller. */
export const bugReportRoute = (who: (req: Request) => Promise<{ id: string } | null>) => createBugReportRoute({
  staff: who, origin: env.siteOrigin, portals: ['staff'], schema: SCHEMA_MARKER, rpc,
  put: (path, bytes, mime) => documents().put(path, bytes, mime),
  drop: (path) => documents().delete(path),
  create: async (me, report) => {
    try { return { ok: true, number: (await server<{ number: string }>('kit_bug_report_create', { p_by: me.id, p: { ...report, portal: 'staff' } })).number }; }
    catch (e) { if (e instanceof Refusal) return { ok: false, message: e.message }; throw e; }
  },
  room: async (me) => rateHit('bug-shot', await rateKeyOf(me.id), 60, '1 hour')
});

/** One picture of a report as the database lets this person read it, or null. */
export async function bugShot(by: string, id: string, n: number): Promise<{ mime: string; body: Uint8Array } | null> {
  const b = await server<{ screenshots?: Shot[] } | null>('kit_bug_reports_read', { p_by: by, p: { id } }).catch(() => null);
  const shot = b?.screenshots?.[n];
  const got = shot && /^bug-reports\//.test(shot.path) ? await documents().get(shot.path) : null;
  return shot && got ? { mime: ['image/png', 'image/jpeg', 'image/webp'].includes(shot.mime) ? shot.mime : 'application/octet-stream', body: got.body as Uint8Array } : null;
}
