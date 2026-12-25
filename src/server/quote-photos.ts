import 'server-only';
import { checkUpload, RULES } from '@almash/kit/security';
import { storeOnce, uploadKey, uploadObjectKey } from '@almash/kit/uploads/server';
import { documents } from '@/integrations/esign';
import { Refusal, server } from '@/lib/db';
import { rateKey } from './request';
import { ownerOf, rpc } from './uploads';

// Photos a client adds to a quote request, by the request's private link (given only after the form's own checks). The
// database reserves the key before the bytes are stored, so an upload that dies halfway is found and removed by the tick.
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function addQuotePhoto(token: string, file: unknown, headers: Headers): Promise<{ ok: true; photos: number } | { ok: false; message: string; again?: true }> {
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Choose a photo first.' };
  if (file.size > RULES.photo.maxBytes) return { ok: false, message: 'That photo is too big.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, RULES.photo);
  if (!check.ok) return check;
  // sent again after a lost answer it is the same photo, not a second one
  const owner = ownerOf.request(token), id = uploadKey(headers);
  try {
    const r = await storeOnce(rpc, { owner, place: 'quote-photo', key: id }, async () => {
      const key = uploadObjectKey('quote-photos', owner, id, check.ext);
      await server('quote_photo_begin', { token, key, rate_key: await rateKey(headers) });
      await documents().put(key, bytes, check.contentType);
      return { photos: (await server<{ photos: number }>('quote_photo_done', { token, key })).photos };
    });
    return r.ok ? { ok: true, photos: r.answer.photos } : { ok: false, again: true, message: 'One moment.' };
  } catch (e) { return e instanceof Refusal ? { ok: false, message: e.message } : { ok: false, again: true, message: 'The photo could not be saved. Try again.' }; }
}
/** One photo of a request by its private link and its place in the list (1 is the first). */
export async function quotePhoto(token: string, n: string) {
  if (!TOKEN.test(token) || !/^[1-9][0-9]?$/.test(n)) return null;
  const r = await server<{ key: string | null } | null>('quote_photo_key', { token, n });
  return r?.key ? documents().get(r.key) : null;
}
/** Uploads that never finished, and photos of a deleted account: the file first, then the row, so a failed delete is tried again. */
export async function sweepQuoteUploads(): Promise<{ removed: number }> {
  const keys = await server<string[]>('job_quote_uploads');
  const gone: string[] = [];
  for (const k of keys) { try { await documents().delete(k); gone.push(k); } catch { /* the next run tries again */ } }
  if (gone.length) await server('quote_upload_gone', { keys: gone });
  return { removed: gone.length };
}
