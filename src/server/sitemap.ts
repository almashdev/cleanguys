import 'server-only';
import type { SitemapUrl } from '@almash/kit/seo';
import { locations } from '@/lib/locations';
import { PAGES } from '@/lib/pages';
import { services } from '@/lib/services';
import { server } from '@/lib/db';
import { earnedUrls } from '@/server/earned';
import { publishedNotes } from '@/server/notes';
import { NOTES_PATH } from '@/features/notes/config';

/** Every indexable, canonical, 200 page: the fixed pages, the hand-written service and city pages, published blog
 *  posts, and the programmatic place pages that pass the quality gate or that people found in search already (and no others). */
export async function sitemapUrls(): Promise<SitemapUrl[]> {
  const fixed: SitemapUrl[] = Object.values(PAGES).map((p) => ({ path: p.path }));
  const hand: SitemapUrl[] = [...services.map((s) => ({ path: `/services/${s.slug}` })), ...locations.map((l) => ({ path: `/locations/${l.slug}` }))];
  const [posts, gated, notes, found] = await Promise.all([
    server<Array<{ slug: string; updated_at: string }>>('blog_list').catch(() => []),
    server<Array<{ path: string; lastmod: string | null }>>('seo_sitemap').catch(() => []),
    publishedNotes(),
    earnedUrls().catch(() => [])
  ]);
  const noteUrls: SitemapUrl[] = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  const listed = new Set(gated.map((g) => g.path));
  return [...fixed, ...hand, ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated_at })), ...noteUrls, ...gated.map((g) => ({ path: g.path, lastmod: g.lastmod })), ...found.filter((p) => !listed.has(p)).map((path) => ({ path }))];
}
