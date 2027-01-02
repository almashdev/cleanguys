import type { Metadata } from 'next';
import { AllServices } from '@/features/seo/AllServices';
import Link from 'next/link';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { SeasonCalendar } from '@/features/seo/SeasonCalendar';
import { postDate, posts } from '@/server/blog';
import { BLOG_PAGE } from '@/features/site-pages/copy';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.blog);

// Posts are served from this app's own database (imported once from the old feed by scripts/import-blog.mjs).
export default async function Blog() {
  const list = await posts();
  return (
    <PageShell title={BLOG_PAGE.title} intro={BLOG_PAGE.intro} trail={[['Blog']]} path="/blog">
      {list.length === 0 ? (
        <SeasonCalendar />
      ) : (
        <ul className="grid gap-8 md:grid-cols-2">
          {list.map((p) => (
            <li key={p.slug} className="rounded-xl border border-border p-6">
              <p className="text-sm text-muted-foreground">{postDate(p.published_at)}</p>
              <h2 className="mt-2 font-heading text-2xl font-bold text-foreground"><Link href={`/blog/${p.slug}`} className="hover:text-primary">{p.title}</Link></h2>
              <p className="mt-3 text-lg text-muted-foreground">{p.excerpt}</p>
            </li>
          ))}
        </ul>
      )}
      <AllServices />
    </PageShell>
  );
}
