import { server } from '@/lib/db';
import { env } from '@/lib/env';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

export const dynamic = 'force-dynamic';
// 200 when the database answers and its schema is the one this build was made for; 503 otherwise. No secrets, no
// error text: monitoring tells "site older than the database" from "broken" by comparing schema and db_schema.
export async function GET() {
  let dbSchema: string | null = null;
  try {
    dbSchema = await Promise.race([
      server<{ db_schema: string }>('health').then((r) => r.db_schema),
      new Promise<null>((r) => setTimeout(() => r(null), 3000))
    ]);
  } catch { dbSchema = null; }
  const ok = dbSchema === SCHEMA_MARKER;
  return Response.json({ ok, biz: env.slug, version: env.version, schema: SCHEMA_MARKER, db_schema: dbSchema }, { status: ok ? 200 : 503, headers: { 'cache-control': 'no-store' } });
}
