import '@almash/kit/blog/blog.css';
import { AllServices } from '@/features/seo/AllServices';
import { BlogIndex, indexMeta } from '@almash/kit/blog/pages';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site';
import { SeasonCalendar } from '@/features/seo/SeasonCalendar';
import { publishedNotes } from '@/server/notes';

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const dynamic = 'force-dynamic';
export const generateMetadata = () => indexMeta(SITE, NOTES);
export default async function Notes() {
  const posts = await publishedNotes();
  return (
    <div className="pt-28">
      <div className="notes-page sm:px-2 lg:px-4"><BlogIndex cfg={NOTES} posts={posts} seo={SITE} /></div>
      {posts.length ? null : <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8"><div className="max-w-4xl"><SeasonCalendar /></div></div>}
      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8"><AllServices /></div>
    </div>
  );
}
