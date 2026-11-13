import { cleanBeacon, cleanBeat, isBeat, isBot, MAX_BEACON_BYTES, within, BEACON_WAIT_MS, BEAT_WAIT_MS } from '@almash/kit/track';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { rateKey } from '@/server/request';

// The first-party beacon. Crawlers are dropped; a batch is cleaned before the one database call; the answer never
// waits long on the database. Nothing a visitor types is ever in a batch.
const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
export async function POST(req: Request) {
  const ua = req.headers.get('user-agent');
  if (isBot(ua, env.allowHeadless)) return done();
  const raw = await req.text();
  if (raw.length > MAX_BEACON_BYTES) return done();
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return done(); }
  if (isBeat(body)) {
    const beat = cleanBeat(body);
    if (beat) await within(server('track_beat', { ...beat }), BEAT_WAIT_MS);
    return done();
  }
  const b = cleanBeacon(body, ua);
  if (!b) return done();
  await within(server('track_ingest', { ...b, rate_key: await rateKey(req.headers) }), BEACON_WAIT_MS);
  if (b.end) await within(server('track_beat', { sid: b.sid, vid: b.vid, end: '1' }), BEAT_WAIT_MS);
  return done();
}
