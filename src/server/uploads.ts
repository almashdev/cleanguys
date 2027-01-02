import 'server-only';
import { sha256 } from '@almash/kit/auth';
import { checkUpload, RULES } from '@almash/kit/security';
import { storeOnce, uploadKey, uploadObjectKey, type Rpc } from '@almash/kit/uploads/server';
import { documents } from '@/integrations/esign';
import { Refusal, server } from '@/lib/db';
import type { ServerName } from '@/lib/db/types';
import { rateHit, rateKeyOf } from './request';
import { looking, LOOKING } from '@/server/view-as';

// The server's half of photos that go out behind the person (kit uploads, REQ-112), for the website and the app. The caller has
// already asked the database who this is and that the job is theirs. A photo either belongs to a record at once (`record`) or waits
// for a save that names it by its upload id; one that no save names is removed by the tick (app.upload_hold).
export const rpc: Rpc = (fn, args) => server(fn as ServerName, args) as never;
/** Whose upload it is: an id from the session, never from the request. */
export const ownerOf = {
  crew: (company: string) => `crew-${company}`, staff: (id: string) => `staff-${id}`,
  // the app's client is known by the verified email, the website's too: one account, one owner, and no address in the row
  client: (email: string) => `client-${sha256(email.toLowerCase())}`, request: (token: string) => `request-${sha256(token)}`
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The signed-in crew company (`session`, or the verified `crew_email`), and with `id` that the job is theirs. */
export const uploadCompany = async (who: { session: string } | { crew_email: string }, id?: string): Promise<string> => {
  if (id !== undefined && !UUID.test(id)) throw new Refusal('That job was not found.', 'P0001');
  return (await server<{ company: string }>('upload_company', { ...who, ...(id === undefined ? {} : { id }) })).company;
};

export type Received = { ok: true; upload: string | null } | { ok: false; status: 400 | 422 | 429 | 503; message: string };
/** One photo or file: size and bytes first, then stored once for its key however often it is sent. */
export async function receive(o: {
  headers: Headers; owner: string; place: string; file: unknown; rule: 'photo' | 'document'; prefix: string;
  /** the job, fee or company it was sent for: a save for another one cannot use it */ about: string;
  perHour: number; record?: (storageKey: string) => Promise<unknown>;
}): Promise<Received> {
  const no = (status: 400 | 422 | 429 | 503, message: string): Received => ({ ok: false, status, message });
  if (await looking()) return no(422, LOOKING);
  const key = uploadKey(o.headers);
  if (!key && !o.record) return no(400, 'The file did not arrive. Add it again.');
  const f = o.file;
  if (!(f instanceof Blob) || f.size === 0) return no(422, 'Choose a file first.');
  if (f.size > RULES[o.rule].maxBytes) return no(422, 'That file is too big.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  const check = checkUpload(bytes, RULES[o.rule]);
  if (!check.ok) return no(422, check.message);
  if (!(await rateHit(`up:${o.place}`, await rateKeyOf(o.owner), o.perHour, '1 hour'))) return no(429, 'That is a lot of files in a short time. The rest follows by itself.');
  try {
    const r = await storeOnce(rpc, { owner: o.owner, place: o.place, key }, async () => {
      const at = uploadObjectKey(o.prefix, o.owner, key, check.ext);
      // told before it is stored, so a file whose save never comes is found and removed
      if (!o.record) await server('upload_hold', { key: at });
      await documents().put(at, bytes, check.contentType);
      // a refusal here (the job closed a moment ago): the file belongs to nothing
      try { await o.record?.(at); } catch (e) { if (e instanceof Refusal) await documents().delete(at).catch(() => undefined); throw e; }
      return { key: at, about: o.about };
    });
    return r.ok ? { ok: true, upload: key } : no(503, 'One moment.');
  } catch (e) {
    return e instanceof Refusal ? no(422, e.message) : no(503, 'The file could not be saved. It is tried again by itself.');
  }
}

/** Where the files of a save are, from their upload ids: only what this account sent, for this job, fee or company. */
export async function uploadedKeys(owner: string, place: string, about: string, ids: unknown, max: number): Promise<string[]> {
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter((x): x is string => typeof x === 'string' && UUID.test(x)))];
  if (!list.length) return [];
  if (list.length > max) throw new Refusal(`Add up to ${max} photos.`, 'P0001');
  const keys = await server<string[]>('upload_answers', { owner, place, about, keys: list });
  if (keys.length !== list.length) throw new Refusal(list.length === 1 ? 'The file is no longer here. Add it again.' : 'A photo is no longer here. Add the photos again.', 'P0001');
  return keys;
}
/** The upload ids a form sends (a JSON list in `uploads`). */
export const sentIds = (f: FormData): unknown => { try { return JSON.parse(String(f.get('uploads') ?? '[]')); } catch { return []; } };

class Said<T> extends Error { readonly answer: T; constructor(answer: T) { super('refused'); this.answer = answer; } }
/**
 * A save that waited for its photos, done once for its key: tried again after a lost answer it gives the first answer. A refusal is
 * not kept, so the person can put it right and press again. Without a key (a form sent straight away) it simply runs.
 */
export async function once<T extends { ok: boolean }>(key: unknown, owner: string, place: string, run: () => Promise<T>): Promise<T> {
  const k = typeof key === 'string' ? uploadKey(key) : null;
  try {
    const r = await storeOnce(rpc, { owner, place, key: k }, async () => { const a = await run(); if (!a.ok) throw new Said(a); return { ...a } as T & Record<string, unknown>; });
    if (!r.ok) throw new Error('still saving');
    return r.answer;
  } catch (e) { if (e instanceof Said) return e.answer as T; throw e; }
}
