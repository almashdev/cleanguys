'use server';
import { revalidatePath } from 'next/cache';
import { showable } from '@/lib/db';
import { catalogue } from '@/server/facts';
import { crewCall, crewOf, storePrivate } from '@/server/legacy-portal';

// What a crew does in the older crew portal (/fleet): the same calls as the app's, for the signed-in company. The database
// checks that each job is the company's own and that a step follows the one before it.
interface State { ok: boolean; message: string }
const v = (f: FormData, k: string, n = 300) => String(f.get(k) ?? '').trim().slice(0, n);
const no = (message: string): State => ({ ok: false, message });
const ENDED = 'Your sign-in has ended. Sign in again.';
async function run(op: string, p: Record<string, unknown>, done: string, paths: string[]): Promise<State> {
  if (!(await crewOf())) return no(ENDED);
  try { await crewCall(op, p); } catch (e) { return no(showable(e)); }
  for (const x of paths) revalidatePath(x);
  return { ok: true, message: done };
}
const jobPaths = (id: string) => [`/fleet/jobs/${id}`, '/fleet/jobs', '/fleet', '/fleet/earnings'];

/** The next step of a job: on the way, started, done. The place is kept when the phone gives it. */
export async function crewStep(_: State, f: FormData) {
  const [id, status] = v(f, 'id', 80).split(':');
  return run('status', { id, status, lat: v(f, 'lat', 12), lng: v(f, 'lng', 12) }, 'Saved.', jobPaths(id ?? ''));
}
export async function crewPhoto(_: State, f: FormData): Promise<State> {
  const id = v(f, 'id', 40); const kind = v(f, 'kind', 10); const file = f.get('photo');
  if (!(file instanceof File) || !file.size || !['before', 'after'].includes(kind)) return no('Choose a photo first.');
  if (!(await crewOf())) return no(ENDED);
  // the job is checked before the file is stored, so nobody fills the storage with files of no job
  try { if (!(await crewCall<object | null>('job', { id }))) return no('That job is not assigned to your crew.'); } catch (e) { return no(showable(e)); }
  const saved = await storePrivate(file, `job-photos/${kind}`);
  if (!saved.ok) return no(saved.message);
  return run('photo', { id, kind, key: saved.key }, 'Photo added.', jobPaths(id));
}
export async function crewMessage(_: State, f: FormData) { const id = v(f, 'id', 40); return run('message', { id, message: v(f, 'message', 2000) }, 'Sent.', [`/fleet/jobs/${id}`]); }
export async function crewAccount(_: State, f: FormData): Promise<State> {
  if (!(await crewOf())) return no(ENDED);
  const logo = f.get('logo');
  let logo_key = '';
  if (logo instanceof File && logo.size) {
    const saved = await storePrivate(logo, 'crew-logos');
    if (!saved.ok) return no(saved.message);
    logo_key = saved.key;
  }
  // a service or an area this form does not list (one the site no longer sells) stays as it is
  let kept: { services: string[]; service_areas: string[] };
  try { kept = await crewCall('account'); } catch (e) { return no(showable(e)); }
  const c = await catalogue();
  const pick = (k: string, all: Array<{ slug: string }>, had: string[]) => { const list = all.map((x) => x.slug); return [...had.filter((x) => !list.includes(x)), ...f.getAll(k).map(String).filter((x) => list.includes(x))]; };
  return run('account_save', { name: v(f, 'name', 120), phone: v(f, 'phone', 40), services: pick('services', c.services, kept.services), service_areas: pick('service_areas', c.areas, kept.service_areas), logo_key }, 'Saved.', ['/fleet/account', '/fleet']);
}
