import { rt } from '@/lib/runtime-env';
import 'server-only';
import { MemoryStore, type Store } from '@almash/kit/storage';
import type { EsignDb } from '@almash/kit/esign';
import type { ServerName } from '@/lib/db/types';
import { server } from '@/lib/db';
import { createServiceClient } from '@/lib/supabase/server';
import { PRIVATE_BUCKET } from '@/server/legacy-portal';

// Signatures through the kit (sign requests, evidence, the signed copy); the database is reached through
// public.server by kit_* names. Signed copies are kept in the private storage bucket the portals already use; a local
// or test run without storage keeps them in memory.
export const esignDb: EsignDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => server(`kit_${fn}` as ServerName, args ?? {}) as Promise<T> };

const g = globalThis as unknown as { __cgDocs?: Store };
function supabaseStore(): Store {
  const bucket = () => createServiceClient().storage.from(PRIVATE_BUCKET);
  return {
    async put(key, body, contentType) { const { error } = await bucket().upload(key, body, { contentType, upsert: false }); if (error) throw new Error('document not stored'); },
    async get(key) { const { data } = await bucket().download(key); return data ? { body: new Uint8Array(await data.arrayBuffer()), contentType: data.type || 'application/pdf' } : null; },
    async delete(key) { await bucket().remove([key]); }
  };
}
export function documents(): Store {
  g.__cgDocs ??= rt('NEXT_PUBLIC_SUPABASE_URL') && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseStore() : new MemoryStore();
  return g.__cgDocs;
}
