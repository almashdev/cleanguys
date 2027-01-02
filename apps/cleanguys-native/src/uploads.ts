import * as ImageManipulator from 'expo-image-manipulator';
import { useEffect } from 'react';
import { appSender, createAppUploads } from '@almash/kit/native-app/uploads';
import { bugReportFinisher, sendBugForm } from '@almash/kit/native-app/BugReport';
import { BUG_REPORT, BUG_SHOT } from '@almash/kit/src/bug-report/queue.ts';
import { Refused, useUploads, WORDS, type Finisher, type Result, type Sender } from '@almash/kit/uploads';
import type { Answer } from './api';
import { cl } from './screens/client/parts';
import { crewApi } from './screens/crew/parts';
import { fleet } from './screens/fleet/data';
import { staff } from './screens/staff/parts';
import { apiBase, apiBuild, getRoles, onRoleGone, tokenFor, type Role } from './session';

// Photos and files that go out behind the person (kit uploads, REQ-112): one queue for the phone. One phone may hold several
// sign-ins, so every photo and save says which one it belongs to (`role`), goes with that sign-in's own token and is
// dropped when that sign-in ends. The queue's key names no one.
export const ME = 'this-phone';
type Args = Record<string, string>;

let turn: Promise<unknown> = Promise.resolve();
/** At most 2000 px, as a JPEG: this also drops the place a phone writes into its photos. One at a time: a large photo fills a phone's memory. */
const small = (send: Sender): Sender => async (job, ctx) => {
  if (!job.type.startsWith('image/')) return send(job, ctx);
  const jpeg = { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG };
  const work = turn.then(async () => {
    const a = await ImageManipulator.manipulateAsync(job.file.uri!, [], jpeg);
    return Math.max(a.width, a.height) > 2000 ? ImageManipulator.manipulateAsync(a.uri, [{ resize: a.width >= a.height ? { width: 2000 } : { height: 2000 } }], jpeg) : a;
  });
  turn = work.catch(() => undefined);
  const made = await work.catch(() => { throw new Refused(WORDS.unreadable); });
  return send({ ...job, type: 'image/jpeg', file: { ...job.file, type: 'image/jpeg', uri: made.uri } }, ctx);
};
const build = () => ({ 'x-cleanguys-build': String(apiBuild) });
const BUGS = '/staff/ops/bug-report';
/** A bug report, whose pictures the server stored already. */
export const sendBug = sendBugForm(apiBase + BUGS, () => tokenFor('staff'), build);
const route = (role: Role | null, path: (a: Args) => string, field?: string) => small(appSender({ url: (a) => apiBase + path(a), headers: build, field,
  getToken: async () => {
    if (!role) return null;
    const t = await tokenFor(role);
    // the keychain is closed while the phone is locked: the photo waits
    if (!t) throw new Error('no sign-in yet');
    return t;
  } }));

const save = (run: (a: Args, files: Result[], key: string) => Promise<Answer<unknown>>): Finisher => async (args, files, { key }) => {
  const r = await run(args as Args, files, key);
  if (r.ok) return;
  if (r.code === 'offline' || r.code === 'rate') throw new Error(r.error);
  throw new Refused(r.error);
};
/** A step of a job waits for the job's photos, which belong to it as soon as they arrive; the server checks they are there. */
const step = (run: (a: Args, key: string) => Promise<Answer<unknown>>): Finisher => async (args, files, ctx) => {
  if (unsentOf((args as Args).id!)) throw new Error('waiting for the photos');
  return save((a, _, key) => run(a, key))(args, files, ctx);
};
/** Where the phone was when a step was pressed: in memory only. */
const places = new Map<string, { lat: number; lng: number } | null>();
const ids = (files: Result[]) => files.map((r) => String(r.upload));

export const uploads = createAppUploads({
  senders: {
    crewPhoto: route('crew', (a) => `/crew/jobs/${a.id}/photos`), crewFile: route('crew', () => '/crew/documents/file'), fleetPhoto: route('fleet', (a) => `/fleet/jobs/${a.id}/photos`),
    problem: route('client', (a) => `/client/jobs/${a.id}/problem-photo`), request: route(null, (a) => `/client/request/${a.token}/photos`),
    evidence: route('staff', () => '/staff/evidence-photo'), [BUG_SHOT]: route('staff', () => BUGS, 'shot')
  },
  finishers: {
    crewStep: step((a, key) => crewApi.status(a.id!, a.status as 'completed', key)), fleetStep: step((a, key) => fleet.advance(a.id!, a.status!, places.get(a.id!) ?? null, key)),
    document: save((a, files, key) => crewApi.sentDocument(a.kind as 'wsib', a.expires_on!, ids(files)[0] ?? '', key)),
    problem: save((a, files, key) => cl.jobProblem(a.id!, { kind: a.kind!, body: a.body!, uploads: ids(files) }, key)),
    evidence: save((a, files, key) => { const { role: _, ...fields } = a; return staff.act('attachEvidence', { ...fields, uploads: ids(files) }, key); }),
    [BUG_REPORT]: bugReportFinisher(sendBug)
  }
});
// the last photo has arrived: a step that waited for it goes now
uploads.onSaved((g) => { if (g.startsWith('job:')) uploads.wake(); });
// a sign-in ended: its photos go with it, and with the last one everything else on the phone
onRoleGone(async (role) => {
  // what waits on the phone is read first: a sign-in can end before any screen has opened the queue
  await uploads.setUser(ME);
  if (!role || !(await getRoles()).length) { places.clear(); await uploads.signOut(); await uploads.setUser(ME); return; }
  for (const f of uploads.finishes.filter((x) => (x.args as Args).role === role)) uploads.discard(f.id);
  for (const j of uploads.jobs.filter((x) => x.args.role === role)) uploads.remove(j.id);
});

const photosOf = (jobId: string, kind: 'before' | 'after') => `job:${jobId}:${kind}`;
export const unsentOf = (jobId: string) => uploads.unsent(photosOf(jobId, 'before')) + uploads.unsent(photosOf(jobId, 'after'));
/** What the picker needs for the before or after photos of a job. */
export const jobPhotos = (role: 'crew' | 'fleet', id: string, kind: 'before' | 'after', already: number) => ({ box: uploads, group: photosOf(id, kind), sender: role === 'crew' ? 'crewPhoto' : 'fleetPhoto', args: { role, id, kind }, alone: true, already, max: 40,
  label: kind === 'before' ? 'Before photos' : 'After photos', chooseLabel: `Add ${kind} photos` });
export const LATER = 'Saves by itself when your photos arrive. You can carry on.';
/** The next step of a job, when its photos are still on their way. Answers what to say, or null when there is nothing to wait for. */
export function stepLater(role: 'crew' | 'fleet', job: { id: string; number: string; status: string; place?: { lat: number; lng: number } | null }): string | null {
  if (!unsentOf(job.id)) return null;
  places.set(job.id, job.place ?? null);
  const ok = uploads.finishWhenSent({ group: `step:${job.id}`, kind: role === 'crew' ? 'crewStep' : 'fleetStep', args: { role, id: job.id, status: job.status }, label: `Job ${job.number}`, href: role === 'crew' ? `/subcontractor/jobs/${job.id}` : `/fleet/jobs/${job.id}` });
  return ok ? LATER : uploads.words.signIn;
}
/** Read the page again when files or a save of this record arrived. */
export function useArrived(id: string, reload: () => unknown): void {
  useUploads(uploads);
  useEffect(() => uploads.onSaved((g) => { if (g.includes(id)) void reload(); }), [id, reload]);
}
