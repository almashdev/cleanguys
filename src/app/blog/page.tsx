import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';
import { postDate, posts } from '@/server/blog';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, PAGES.blog);

// Posts are served from this app's own database (imported once from the old feed by scripts/import-blog.mjs).
export default async function Blog() {
  const list = await posts();
  return (
    <PageShell title="Property care tips" intro="Guides and seasonal advice for looking after the outside of your home or business in the GTA." trail={[['Blog']]} path="/blog">
      {list.length === 0 ? (
        <p className="text-lg text-muted-foreground">New guides are on the way. In the meantime, see <Link href="/services" className="text-primary underline">our exterior property services</Link> or <Link href="/faq" className="text-primary underline">read the questions and answers</Link>.</p>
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
    </PageShell>
  );
}
