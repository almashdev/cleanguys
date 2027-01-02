import { server } from '@/lib/db';
import { rateKey } from '@/server/request';

export const dynamic = 'force-dynamic';
export interface AddressItem { line: string; city: string | null; postal: string | null }
/** Address suggestions while a person types, from our own copy of the open address file (0255): nothing typed leaves the server.
 *  The database limits each visitor by the hour. Trouble is an empty list: the field is then a plain text field. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').slice(0, 120);
  const r = q.trim().length < 4 ? { items: [] } : await server<{ items: AddressItem[] }>('address_suggest', { q, rate_key: await rateKey(req.headers) }).catch(() => ({ items: [] }));
  return Response.json(r, { headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
