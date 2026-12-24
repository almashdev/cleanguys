import 'server-only';
import { env } from '@/lib/env';
import { readStations, type Station } from './forecast';

export interface Box { west: number; south: number; east: number; north: number }
const BASE = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items';

/** The forecast for every ECCC city in the box: one read, ten seconds at most. Throws when the service does not answer. */
export async function forecast(box: Box): Promise<Station[]> {
  if (env.weatherProvider === 'off') return [];
  if (env.weatherProvider === 'fake') return fake(box);
  const url = `${BASE}?f=json&limit=100&bbox=${[box.west, box.south, box.east, box.north].map((n) => n.toFixed(3)).join(',')}`;
  const r = await fetch(url, { headers: { accept: 'application/geo+json, application/json', 'user-agent': `CleanGuys schedule (${env.siteOrigin})` }, signal: AbortSignal.timeout(10_000), cache: 'no-store' });
  if (!r.ok) throw new Error(`weather service answered ${r.status}`);
  return readStations(await r.json());
}

/** Tests and local work: one city in the middle of the box, wet and windy tomorrow, fair after that. */
function fake(b: Box): Station[] {
  const day = (i: number) => new Date(Date.now() + i * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  return [{ name: 'Test City', lat: (b.north + b.south) / 2, lng: (b.east + b.west) / 2, days: Array.from({ length: 7 }, (_, i) => ({ day: day(i),
    wet_pct: i === 1 ? 80 : 10, wind_kmh: i === 1 ? 60 : 15, low_c: 12, high_c: 20, text: i === 1 ? '80 percent chance of showers. Wind southwest 40 km/h gusting to 60. High 20.' : 'Sunny. High 20.' })) }];
}
