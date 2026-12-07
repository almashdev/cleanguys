import '@almash/kit/blog/blog.css';
import { BlogIndex, indexMeta } from '@almash/kit/blog/pages';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site';
import { publishedNotes } from '@/server/notes';

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const dynamic = 'force-dynamic';
export const generateMetadata = () => indexMeta(SITE, NOTES);
export default async function Notes() {
  return <div className="pt-28"><BlogIndex cfg={NOTES} posts={await publishedNotes()} seo={SITE} /></div>;
}
