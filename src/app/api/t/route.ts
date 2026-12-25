import { cleanBeacon, cleanBeat, isBeat, isBot, MAX_BEACON_BYTES, within, BEACON_WAIT_MS, BEAT_WAIT_MS } from '@almash/kit/track';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { rateKey } from '@/server/request';
import { seeVisit } from '@/server/live-map';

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
    if (beat) await Promise.all([within(server('track_beat', { ...beat }), BEAT_WAIT_MS), within(seeVisit(req.headers, beat.end ? 'end' : 'beat', beat), BEAT_WAIT_MS)]);
    return done();
  }
  const b = cleanBeacon(body, ua);
  if (!b) return done();
  const views = b.events.filter((e) => e.k === 'page_view');
  await Promise.all([within(server('track_ingest', { ...b, rate_key: await rateKey(req.headers) }), BEACON_WAIT_MS),
    views.length ? within(seeVisit(req.headers, 'page', { sid: b.sid, path: views.at(-1)!.path, ref: b.ref, utm: b.utm }), BEAT_WAIT_MS) : null]);
  if (b.end) await Promise.all([within(server('track_beat', { sid: b.sid, vid: b.vid, end: '1' }), BEAT_WAIT_MS), within(seeVisit(req.headers, 'end', { sid: b.sid }), BEAT_WAIT_MS)]);
  return done();
}
