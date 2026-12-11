import 'server-only';
import { bugShotKey, type BugReportRead } from '@almash/kit/bug-report';
import { documents } from '@/integrations/esign';
import { server } from '@/lib/db';

type Shot = { path: string; mime: string; bytes: number; kind: string };
/** Keeps a checked bug report's pictures in the private store (keys made here) and records the report. One place for the
 *  site's /api/bug-report and the app's staff route. */
export async function storeBugReport(by: string, r: Extract<BugReportRead, { ok: true }>) {
  const shots: Shot[] = [];
  for (const s of r.shots) {
    const path = bugShotKey(r.report.id, s.ext);
    await documents().put(path, s.bytes, s.mime);
    shots.push({ path, mime: s.mime, bytes: s.bytes.length, kind: s.kind });
  }
  return server<{ id: string; number: string }>('kit_bug_report_create', { p_by: by, p: { ...r.report, portal: 'staff', screenshots: shots } });
}

/** One picture of a report as the database lets this person read it, or null. */
export async function bugShot(by: string, id: string, n: number): Promise<{ mime: string; body: Uint8Array } | null> {
  const b = await server<{ screenshots?: Shot[] } | null>('kit_bug_reports_read', { p_by: by, p: { id } }).catch(() => null);
  const shot = b?.screenshots?.[n];
  const got = shot && /^bug-reports\//.test(shot.path) ? await documents().get(shot.path) : null;
  return shot && got ? { mime: ['image/png', 'image/jpeg', 'image/webp'].includes(shot.mime) ? shot.mime : 'application/octet-stream', body: got.body as Uint8Array } : null;
}
