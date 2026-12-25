import { rt } from '@/lib/runtime-env';
import 'server-only';
import { MemoryStore, supabaseStore, type Store } from '@almash/kit/storage';
import type { EsignDb } from '@almash/kit/esign';
import type { ServerName } from '@/lib/db/types';
import { server } from '@/lib/db';
import { env } from '@/lib/env';

// Signatures through the kit (sign requests, evidence, the signed copy); the database is reached through
// public.server by kit_* names.
export const esignDb: EsignDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => server(`kit_${fn}` as ServerName, args ?? {}) as Promise<T> };

export const PRIVATE_BUCKET = 'cleanguys-private';
const g = globalThis as unknown as { __cgDocs?: Store };
/** Every private file (signed copies, photos, company papers): on the site's own storage on the server, in the nightly backup.
 *  The live site never keeps a file in memory: without its key a write fails, the person is told, and nothing is lost quietly. */
export function documents(): Store {
  return (g.__cgDocs ??= store());
}
function store(): Store {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = env.appEnv === 'production' ? `http://${env.slug}-storage:5000` : rt('NEXT_PUBLIC_SUPABASE_URL') && `${rt('NEXT_PUBLIC_SUPABASE_URL')}/storage/v1`;
  if (serviceKey && url) return supabaseStore({ url, serviceKey, bucket: PRIVATE_BUCKET });
  if (env.appEnv !== 'production') return new MemoryStore();
  const none = async (): Promise<never> => { throw new Error('The file storage has no key on this server'); };
  return { put: none, get: none, delete: none };
}
