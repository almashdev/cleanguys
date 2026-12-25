import { torontoAt } from '@almash/kit/time';

// The forecast of Environment and Climate Change Canada, read from its open City Page Weather collection (MSC GeoMet, no
// key). Its licence allows commercial use with the attribution below; Open-Meteo's free service does not (its terms: for
// non-commercial use only). The shape follows ECCC's own loader (github.com/ECCC-MSC/msc-pygeoapi, citypageweather_realtime).
export interface Day { day: string; wet_pct: number; wind_kmh: number | null; low_c: number | null; high_c: number | null; text: string }
export interface Station { name: string; lat: number; lng: number; days: Day[] }

type En = { en?: unknown } | null | undefined;
interface Period { period?: { value?: En }; textSummary?: En; temperatures?: { temperature?: Array<{ class?: En; value?: En }> }; winds?: { periods?: Array<{ speed?: { value?: En } | null; gust?: { value?: En } | null }> } }
interface Feature { geometry?: { coordinates?: [number, number] }; properties?: { name?: En; forecastGroup?: { timestamp?: En; forecasts?: Period[] } } }

const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WET = /\b(rain|showers?|drizzle|snow|flurries|thunderstorms?|hail|ice pellets)\b/i;
const en = (v: En): string => (v && v.en !== null && v.en !== undefined ? String(v.en) : '');
const num = (v: En): number | null => { const t = en(v).trim(); const n = Number(t); return t !== '' && Number.isFinite(n) ? n : null; };

/** The chance of anything wet, from the forecast's own words: "60 percent chance of showers" is 60, "A risk of
 *  thunderstorms" 30 (ECCC's word for a small chance), rain with no percent is certain. */
export function wetChance(text: string): number {
  let most = 0;
  for (const s of text.split(/\.\s*/)) {
    // "Clearing", "ending near noon" and the amounts say nothing new about the chance
    if (!WET.test(s)) continue;
    const pct = /(\d{1,3}) percent chance/i.exec(s);
    most = Math.max(most, pct ? Math.min(Number(pct[1]), 100) : /\brisk of\b/i.test(s) ? 30 : 100);
  }
  return most;
}

/** One city's forecast by day. Crews work by day, so the wet chance and the wind are the daytime's; the low is the lower
 *  of the nights on either side, which is what a sealer has to survive. */
export function readStation(f: Feature): Station | null {
  const [lng, lat] = f.geometry?.coordinates ?? [];
  const name = en(f.properties?.name), g = f.properties?.forecastGroup, issued = en(g?.timestamp);
  const at = issued ? torontoAt(issued) : null;
  if (!name || typeof lat !== 'number' || typeof lng !== 'number' || !at || !g?.forecasts?.length) return null;
  const days = new Map<string, Day>();
  const cursor = new Date(Date.UTC(at.year, at.month - 1, at.day, 12));
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const night: Array<[string, number]> = [];
  g.forecasts.forEach((p, i) => {
    const label = en(p.period?.value), isNight = /night/i.test(label), dow = WEEK.findIndex((w) => label.startsWith(w));
    if (dow < 0) return;
    // the periods run forward from the issue day; one issued after midnight can still open with the evening before
    if (i === 0 && (cursor.getUTCDay() + 6) % 7 === dow) cursor.setUTCDate(cursor.getUTCDate() - 1);
    while (cursor.getUTCDay() !== dow) cursor.setUTCDate(cursor.getUTCDate() + 1);
    const temp = (c: string) => num(p.temperatures?.temperature?.find((t) => en(t.class) === c)?.value);
    if (isNight) { const low = temp('low'); if (low !== null) night.push([key(cursor), low]); return; }
    const winds = (p.winds?.periods ?? []).flatMap((w) => [num(w.speed?.value), num(w.gust?.value)]).filter((n): n is number => n !== null);
    const text = en(p.textSummary);
    days.set(key(cursor), { day: key(cursor), wet_pct: wetChance(text), wind_kmh: winds.length ? Math.max(...winds) : null, low_c: null, high_c: temp('high') ?? temp('low'), text: text.slice(0, 400) });
  });
  for (const d of days.values()) {
    const before = key(new Date(Date.parse(`${d.day}T12:00:00Z`) - 86_400_000));
    const lows = night.filter(([k]) => k === d.day || k === before).map(([, v]) => v);
    d.low_c = lows.length ? Math.min(...lows) : null;
  }
  return days.size ? { name, lat, lng, days: [...days.values()] } : null;
}
export const readStations = (body: unknown): Station[] => ((body as { features?: Feature[] } | null)?.features ?? []).map(readStation).filter((s): s is Station => s !== null);
