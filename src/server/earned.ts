import 'server-only';
import { earnedPages } from '@almash/kit/seo';
import { server } from '@/lib/db';
import { parse, parseVersus, pathOf } from '@/lib/seo/grid';
import { findGrid, findHub, findVersus } from './grid';
import { seoPage } from './seo-page';

/** Pages people found in search (almash REQ-112, app.seo_earned): the gate that keeps weak pages out of search never hides them. */
export const earned = earnedPages({ load: () => server<string[]>('seo_earned_paths') });

/** The page still answers at this address by itself: no page that is gone, moved or written another way is listed. */
async function stands(path: string): Promise<boolean> {
  const [family, ...parts] = path.slice(1).split('/');
  if (family === 'get') { const a = parse(parts); if (!a || pathOf(a) !== path) return false; const l = await findGrid(a); return !!l && !l.alias; }
  if (family === 'versus') return !!parseVersus(parts) && !!(await findVersus(parts));
  if (family === 'in') return parts.length === 1 && !!(await findHub(parts[0]!));
  if (family === 'services' && parts.length === 2) { const pg = await seoPage(parts[0]!, parts[1]!); return pg.status === 'ok' && path === `/services/${pg.service.slug}/${pg.place.slug}`; }
  return false; // every other page has no gate: the sitemap has it already
}
/** The found pages for the sitemap, the most found first. */
export async function earnedUrls(): Promise<string[]> {
  const list = (await earned.list()).filter((p) => /^\/(get|versus|in|services)\//.test(p)).slice(0, 1000), out: string[] = [];
  for (let i = 0; i < list.length; i += 20) {   // twenty at a time: the database serves people too
    const part = list.slice(i, i + 20), ok = await Promise.all(part.map((p) => stands(p).catch(() => false)));
    out.push(...part.filter((_, n) => ok[n]));
  }
  return out;
}
