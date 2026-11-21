import 'server-only';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { verifiedEmail } from '@/lib/identity';

// Guards and private files for the existing client and crew portals (they move onto the door in R2 and R3).
export const PRIVATE_BUCKET = 'cleanguys-private';
const SIGNED_SECONDS = 600;

/** The signed-in crew company, or null: a client account is not a crew. */
export async function crewOf(): Promise<{ email: string; fleet: { id: string; name: string; status: string } } | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const email = verifiedEmail(user);
  if (!email) return null;
  const { data: fleet } = await createServiceClient().from('cleanguys_fleets').select('id, name, status').eq('owner_email', email).maybeSingle();
  return fleet ? { email, fleet } : null;
}

/** A photo or logo read from its own bytes, stored under a key the server made, in the private bucket. */
export async function storePrivate(file: File, prefix: string): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, RULES.photo);
  if (!check.ok) return check;
  const key = storageKey(prefix, check.ext);
  const { error } = await createServiceClient().storage.from(PRIVATE_BUCKET).upload(key, bytes, { contentType: check.contentType, upsert: false });
  return error ? { ok: false, message: 'The file could not be saved. Try again.' } : { ok: true, key };
}

/** Rows with a private key get a link that works for ten minutes; older rows keep their link until cutover moves the files. */
export async function withSignedUrls<T extends { url?: string | null; storage_key?: string | null }>(rows: T[] | null): Promise<Array<T & { url: string }>> {
  const list = rows ?? [];
  const keys = list.map((r) => r.storage_key).filter((k): k is string => !!k);
  const signed = new Map<string, string>();
  if (keys.length) {
    const { data } = await createServiceClient().storage.from(PRIVATE_BUCKET).createSignedUrls(keys, SIGNED_SECONDS);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
  }
  return list.map((r) => ({ ...r, url: (r.storage_key && signed.get(r.storage_key)) || r.url || '' })).filter((r) => r.url);
}
export async function signedUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  const { data } = await createServiceClient().storage.from(PRIVATE_BUCKET).createSignedUrl(key, SIGNED_SECONDS);
  return data?.signedUrl ?? null;
}
