'use server';
import { revalidatePath } from 'next/cache';
import { choicesFromForm, CREW_NOTICE_COPY } from '@/features/notices/choices';
import { server, showable } from '@/lib/db';
import { catalogue } from '@/server/facts';
import { crewCall, crewOf, storePrivate } from '@/server/legacy-portal';
import { once, ownerOf } from '@/server/uploads';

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
export async function crewStep(_: State, f: FormData): Promise<State> {
  const [id, status] = v(f, 'id', 80).split(':');
  const crew = await crewOf();
  if (!crew) return no(ENDED);
  // a step that waited for its photos has a key: sent twice it is one step
  return once(f.get('key'), ownerOf.crew(crew.fleet.id), 'fleet-step', () => run('status', { id, status, lat: v(f, 'lat', 12), lng: v(f, 'lng', 12) }, 'Saved.', jobPaths(id ?? '')));
}
export async function crewMessage(_: State, f: FormData) { const id = v(f, 'id', 40); return run('message', { id, message: v(f, 'message', 2000) }, 'Sent.', [`/fleet/jobs/${id}`]); }
/** What we send you (0240): every kind in one save. */
export async function crewNotices(_: State, f: FormData): Promise<State> {
  const crew = await crewOf();
  if (!crew) return no(ENDED);
  try { await server('crew_notices_save', { crew_email: crew.email, choices: choicesFromForm(f) }); } catch (e) { return no(showable(e)); }
  revalidatePath('/fleet/account');
  return { ok: true, message: CREW_NOTICE_COPY.saved };
}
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
