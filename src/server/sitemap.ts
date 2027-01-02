import 'server-only';
import type { SitemapUrl } from '@almash/kit/seo';
import { answerPaths } from '@almash/kit/answers';
import { ANSWERS } from '@/lib/answers';
import { locations } from '@/lib/locations';
import { PAGES } from '@/lib/pages';
import { services } from '@/lib/services';
import { sharedRead } from '@almash/kit/db';
import { server } from '@/lib/db';
import { publishedNotes } from '@/server/notes';
import { NOTES_PATH } from '@/features/notes/config';

/** Every indexable, canonical, 200 page: the fixed pages, the hand-written service and city pages, published blog
 *  posts, and the service in place pages. The grid has its own index (/sitemap-grid.xml). */
export async function sitemapUrls(): Promise<SitemapUrl[]> {
  const fixed: SitemapUrl[] = Object.values(PAGES).map((p) => ({ path: p.path }));
  const hand: SitemapUrl[] = [{ path: '/in' }, ...answerPaths(ANSWERS).slice(1).map((path) => ({ path })), ...services.map((s) => ({ path: `/services/${s.slug}` })), ...locations.map((l) => ({ path: `/locations/${l.slug}` }))];
  const [posts, places, notes] = await Promise.all([
    // a failed read answers with the last good list; with none kept the file says busy, never a list with pages missing
    sharedRead('sitemap_blog', () => server<Array<{ slug: string; updated_at: string }>>('blog_list')),
    sharedRead('sitemap_places', () => server<Array<{ path: string; lastmod: string | null }>>('seo_sitemap')),
    publishedNotes()
  ]);
  const noteUrls: SitemapUrl[] = notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : [];
  return [...fixed, ...hand, ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated_at })), ...noteUrls, ...places.map((g) => ({ path: g.path, lastmod: g.lastmod }))];
}
