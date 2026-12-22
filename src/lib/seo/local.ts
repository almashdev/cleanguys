// The local facts of a place page: the shared kit place data (Statistics Canada census, climate normals, by-law pages), read
// from the committed files. A place with no census row of its own shows the figures of the nearest city, under that city's name.
import path from 'node:path';
import { dataset, makeCtx, placeBoard } from '@almash/kit/place-data';
import type { VizSection } from '@almash/kit/seo-viz';
import { placeIndex, type Place, type PlaceIndex } from './world.ts';

const DIR = path.join(process.cwd(), 'node_modules', '@almash', 'kit', 'data', 'place-data');
/** Blocks about the people and homes of a city, then blocks about the spot itself. By-laws are the place's own or not shown:
 *  the nearest city can be another municipality with other rules. */
const CITY = ['people', 'dwellings', 'tenure'] as const;
const SPOT = ['bylaws', 'daylight', 'holidays'] as const;

/** The place whose published figures the page shows: itself, else its nearest city. Null when neither has any. */
export function figuresPlace(p: Place, idx: PlaceIndex = placeIndex()): Place | null {
  const rows = dataset('census', DIR)?.rows ?? {}; const city = idx.nearestCity(p);
  return p.slug in rows ? p : city && city.slug in rows ? city : null;
}
/** `own`: the figures are the place's own, so its census population replaces the GeoNames one. */
export function localBoard(p: Place, idx: PlaceIndex = placeIndex()): { sections: VizSection[]; sources: string[]; own: boolean } {
  const from = figuresPlace(p, idx); if (!from) return { sections: [], sources: [], own: false };
  const ref = (x: Place) => makeCtx({ slug: x.slug, name: x.name, lat: x.lat, lng: x.lng, kind: x.kind, parent: null }, undefined, DIR);
  const city = placeBoard(ref(from), CITY); const climate = placeBoard(ref(p), ['climate']); const spot = placeBoard(ref(p), SPOT);
  const weather = climate.sections.length ? climate : placeBoard(ref(from), ['climate']);
  const named = from === p ? city.sections : city.sections.map((s) => ({ ...s, heading: `${s.heading}: ${from.name}, the nearest city` }));
  return { own: from === p, sections: [...named, ...weather.sections, ...spot.sections], sources: [...new Set([city, weather, spot].flatMap((b) => b.sources.map((s) => s.name)))] };
}
