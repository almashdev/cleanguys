import type { Metadata } from 'next';
import { AllServices } from '@/features/seo/AllServices';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { article } from '@almash/kit/seo';
import { JsonLd } from '@/components/json-ld';
import { PageShell } from '@/components/page-shell';
import { pageMeta } from '@/lib/meta';
import { SITE } from '@/lib/site';
import { post, postDate } from '@/server/blog';

export const dynamic = 'force-dynamic';
interface Props { params: Promise<{ slug: string }> }
const fit = (s: string, min: number, max: number, pad: string) => { const t = s.trim().slice(0, max); return t.length >= min ? t : `${t} ${pad}`.trim().slice(0, max); };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await post((await params).slug);
  if (!p) return pageMeta(SITE, { title: 'Post not found on the blog', description: 'That post does not exist. See every CleanGuys guide and seasonal tip on the blog page.', path: '/blog', noindex: true });
  return pageMeta(SITE, { title: fit(p.title, 20, 48, 'from CleanGuys'), description: fit(p.excerpt || p.title, 70, 160, 'A guide from CleanGuys on exterior property care for homes and businesses in the GTA.'), path: `/blog/${p.slug}`, type: 'article', published: p.published_at, modified: p.updated_at, image: p.cover_url });
}

export default async function BlogPost({ params }: Props) {
  const p = await post((await params).slug);
  if (!p) notFound();
  return (
    <PageShell title={p.title} intro={`${postDate(p.published_at)} · ${p.author}`} trail={[['Blog', '/blog'], [p.title]]} path={`/blog/${p.slug}`}>
      {/* body_html is cleaned when the post is saved (scripts/import-blog.mjs): no scripts, styles or event attributes */}
      <article className="space-y-4 text-lg leading-relaxed text-muted-foreground [&_a]:text-primary [&_a]:underline [&_h2]:mt-10 [&_h2]:font-heading [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-foreground [&_h3]:mt-6 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_li]:ml-6 [&_li]:list-disc" dangerouslySetInnerHTML={{ __html: p.body_html }} />
      <p className="mt-12 text-lg"><Link href="/quote" className="text-primary underline">Ask CleanGuys for a free estimate</Link> or <Link href="/blog" className="text-primary underline">read more property care tips</Link>.</p>
      <AllServices />
      <JsonLd nodes={[article(SITE, { headline: p.title, path: `/blog/${p.slug}`, description: p.excerpt, image: p.cover_url ?? undefined, published: p.published_at, modified: p.updated_at, author: p.author })]} />
    </PageShell>
  );
}
