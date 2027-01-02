import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { checkUpload, RULES, storageKey } from '@almash/kit/security';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { server } from '@/lib/db';
import { documents, PRIVATE_BUCKET } from '@/integrations/esign';
import { verifiedEmail } from '@/lib/identity';
import { configured } from '@/server/client';
import { looking, LOOKING, viewNow } from '@/server/view-as';

// Guards and private files for the existing client and crew portals (their data goes through public.server since 0121).
const SIGNED_SECONDS = 600;

/** The signed-in crew company, or null: a client account is not a crew, and a declined or suspended company has no portal. */
export const crewOf = cache(async (): Promise<{ email: string; fleet: { id: string; name: string; status: string } } | null> => {
  const v = await viewNow();
  let email: string | null = v && v !== 'ended' && v.kind === 'crew' ? v.who : null;
  if (!v) {
    if (!configured()) return null;
    email = verifiedEmail((await (await createClient()).auth.getUser()).data.user);
  }
  if (!email) return null;
  const fleet = await server<{ id: string; name: string; status: string } | null>('fleet_web', { op: 'whoami', crew_email: email });
  return fleet ? { email, fleet } : null;
});
/** One read or write of the crew portal for the signed-in company (app.fleet_app, 0077: every id is checked against it). */
export async function crewCall<T = Record<string, unknown>>(op: string, p: Record<string, unknown> = {}): Promise<T> {
  const crew = await crewOf();
  if (!crew) redirect('/fleet/login');
  return server<T>('fleet_web', { ...p, op, crew_email: crew.email });
}

/** A photo or logo read from its own bytes, stored under a key the server made, in the private bucket. */
export async function storePrivate(file: File, prefix: string): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  if (await looking()) return { ok: false, message: LOOKING };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, RULES.photo);
  if (!check.ok) return check;
  const key = storageKey(prefix, check.ext);
  try { await documents().put(key, bytes, check.contentType); } catch { return { ok: false, message: 'The file could not be saved. Try again.' }; }
  return { ok: true, key };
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
