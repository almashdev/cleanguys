'use client';
import { createUploads, formSender, Refused, type Finisher, type Outbox, type Result } from '@almash/kit/uploads';
import { BUG_REPORT, BUG_SHOT, bugReportFinisher, bugShotSender } from '@almash/kit/bug-report/queue';

// The photos that go out behind the person (kit uploads, REQ-112), one queue for each sign-in: the crew portals, the office, the
// client account and a visitor's quote request never see each other's files. A place is a route of /api/uploads/[place], which
// asks again who this is and whose job it is. The tray that shows a queue is in ./Tray.
export type Side = 'staff' | 'crew' | 'fleet' | 'client' | 'request';
const photo = formSender((a) => `/api/uploads/${a.place}`);
const request = formSender('/api/quote-request/photos');

/** The words the person typed and the ids of their files, as the server action reads them. The key makes a repeat the same save. */
function form(fields: Record<string, string>, files: Result[], key: string): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  f.append('uploads', JSON.stringify(files.map((r) => r.upload)));
  f.append('key', key);
  return f;
}
type Answer = { ok: boolean; message: string };
export type Saver = (fields: Record<string, string>, files: Result[], key: string) => Promise<Answer>;
const START = { ok: true, message: '' };
// loaded when a save runs: a page carries only the queue
export const SAVES = {
  evidence: async (a, r, key) => (await import('@/server/actions/staff')).attachEvidence(START, form(a, r, key)),
  document: async (a, r, key) => (await import('@/server/actions/sub')).uploadSubDocument(START, form(a, r, key)),
  problem: async (a, r, key) => (await import('@/server/actions/client-more')).reportProblem(START, form(a, r, key)),
  crewStep: async (a, r, key) => (await import('@/server/actions/sub')).setJobStatus(START, form(a, r, key)),
  fleetStep: async (a, r, key) => (await import('@/server/actions/crew')).crewStep(START, form({ ...a, ...places.get(a.id ?? '') }, r, key))
} satisfies Record<string, Saver>;
/** Where the phone was when a step was pressed: in memory only, never kept on the device. */
export const places = new Map<string, { lat: string; lng: string }>();

export const photosOf = (jobId: string) => [`job:${jobId}:before`, `job:${jobId}:after`];
/** Photos of a job still on their way (or refused, until the person takes them away). */
export const unsentOf = (box: Outbox, jobId: string) => photosOf(jobId).reduce((n, g) => n + box.unsent(g), 0);

const all = new Map<Side, Outbox>();
export function box(side: Side): Outbox {
  const had = all.get(side);
  if (had) return had;
  const finish = (save: Saver, waits: boolean): Finisher => async (args, files, { key }) => {
    const a = args as Record<string, string>;
    // a step of a job waits for that job's photos, which belong to it as soon as they arrive; the server checks they are there
    if (waits && unsentOf(made, (a.id ?? '').split(':')[0]!)) throw new Error('waiting for the photos');
    const r = await save(a, files, key);
    if (!r.ok) throw new Refused(r.message);
  };
  const made = createUploads({ name: `cg-${side}`, senders: { photo, request, [BUG_SHOT]: bugShotSender() },
    finishers: { evidence: finish(SAVES.evidence, false), document: finish(SAVES.document, false), problem: finish(SAVES.problem, false), crewStep: finish(SAVES.crewStep, true), fleetStep: finish(SAVES.fleetStep, true), [BUG_REPORT]: bugReportFinisher() } });
  // the last photo has arrived: a step that waited for it goes now
  made.onSaved((g) => { if (g.startsWith('job:')) made.wake(); });
  all.set(side, made);
  return made;
}
/** Sign out: nothing of this person stays on the device. A slow browser store never holds the person up. */
export async function forget(...sides: Side[]): Promise<void> {
  await Promise.race([Promise.all(sides.map((s) => box(s).signOut())), new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
}
